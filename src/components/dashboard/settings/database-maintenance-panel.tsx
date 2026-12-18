"use client";

import * as React from "react";
import {
	Alert,
	Box,
	Button,
	Card,
	CardActions,
	CardContent,
	CardHeader,
	CircularProgress,
	Dialog,
	DialogActions,
	DialogContent,
	DialogContentText,
	DialogTitle,
	Divider,
	FormControl,
	Grid,
	IconButton,
	InputLabel,
	MenuItem,
	Select,
	Stack,
	Tooltip,
	Typography,
} from "@mui/material";
import {
	BackupOutlined,
	CalculateOutlined,
	CompressOutlined,
	DeleteOutlined,
	DeleteSweepOutlined,
	HelpOutline,
	RefreshOutlined,
	RestoreOutlined,
	StorageOutlined,
} from "@mui/icons-material";
import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

import {
	smartdnsServer,
	type DatabaseBackupFile,
	type DatabaseBackupResult,
	type DatabaseCleanupResult,
	type DatabaseInfo,
	type DatabaseRecalculateResult,
	type DatabaseVacuumResult,
	type ServerError,
} from "@/lib/backend/server";
import { size2str } from "@/lib/utils";

const queryClient = new QueryClient({
	defaultOptions: {
		queries: {
			refetchOnWindowFocus: false,
			gcTime: 0,
			retry: false,
		},
	},
});

const DATABASE_INFO_KEY = ["database", "info"];
const DATABASE_BACKUPS_KEY = ["database", "backups"];

type RetentionDays = 7 | 14 | 21;

const outlinedButtonSx = (color: "primary" | "error"): Record<string, unknown> => ({
	borderColor: `${color}.main`,
	color: `${color}.main`,
	"&:not(.Mui-disabled):hover": {
		borderColor: `${color}.dark`,
		backgroundColor: `${color}.dark`,
		color: `${color}.contrastText`,
	},
});

const PRIMARY_OUTLINED_SX = outlinedButtonSx("primary");
const ERROR_OUTLINED_SX = outlinedButtonSx("error");

function DatabaseMaintenancePanelInner(): React.JSX.Element {
	const { t } = useTranslation();
	const queryClient = useQueryClient();

	const [backupLoading, setBackupLoading] = React.useState(false);
	const [backupResult, setBackupResult] = React.useState<DatabaseBackupResult | null>(null);
	const [backupError, setBackupError] = React.useState("");
	const [selectedBackup, setSelectedBackup] = React.useState("");
	const [deleteConfirmOpen, setDeleteConfirmOpen] = React.useState(false);
	const [deleteLoading, setDeleteLoading] = React.useState(false);
	const [deleteResult, setDeleteResult] = React.useState("");
	const [deleteError, setDeleteError] = React.useState("");
	const [restoreDialogOpen, setRestoreDialogOpen] = React.useState(false);

	const [retentionDays, setRetentionDays] = React.useState<RetentionDays>(7);
	const [confirmOpen, setConfirmOpen] = React.useState(false);
	const [cleanupLoading, setCleanupLoading] = React.useState(false);
	const [cleanupResult, setCleanupResult] = React.useState<DatabaseCleanupResult | null>(null);
	const [cleanupError, setCleanupError] = React.useState("");

	const [recalcLoading, setRecalcLoading] = React.useState(false);
	const [recalcResult, setRecalcResult] = React.useState<DatabaseRecalculateResult | null>(null);
	const [recalcError, setRecalcError] = React.useState("");
	const [recalcConfirmOpen, setRecalcConfirmOpen] = React.useState(false);

	const [vacuumLoading, setVacuumLoading] = React.useState(false);
	const [vacuumResult, setVacuumResult] = React.useState<DatabaseVacuumResult | null>(null);
	const [vacuumError, setVacuumError] = React.useState("");

	const {
		data: info,
		error: infoError,
		isFetching: infoFetching,
		refetch: refetchInfo,
	} = useQuery<DatabaseInfo>({
		queryKey: DATABASE_INFO_KEY,
		queryFn: async () => {
			const ret = await smartdnsServer.GetDatabaseInfo();
			if (ret.error) {
				throw new Error(smartdnsServer.getErrorMessage(ret.error));
			}
			if (!ret.data) {
				throw new Error(t("Failed to load database info"));
			}
			return ret.data;
		},
	});

	const {
		data: backups,
		error: backupsError,
		isFetching: backupsFetching,
		refetch: refetchBackups,
	} = useQuery<DatabaseBackupFile[]>({
		queryKey: DATABASE_BACKUPS_KEY,
		queryFn: async () => {
			const ret = await smartdnsServer.GetDatabaseBackups();
			if (ret.error) {
				throw new Error(smartdnsServer.getErrorMessage(ret.error));
			}
			if (!ret.data) {
				throw new Error(t("Failed to load database backups"));
			}
			return ret.data;
		},
	});

	const backupList = backups ?? [];
	const effectiveSelectedBackup = backupList.some((backup) => backup.file_name === selectedBackup)
		? selectedBackup
		: backupList.length > 0
			? backupList[0].file_name
			: "";

	const formatError = React.useCallback(
		(error: ServerError): string => {
			if (!error) {
				return t("Failed");
			}
			const message = smartdnsServer.getErrorMessage(error);
			return t(message);
		},
		[t]
	);

	const handleBackup = React.useCallback(async (): Promise<void> => {
		setBackupLoading(true);
		setBackupResult(null);
		setBackupError("");
		const ret = await smartdnsServer.BackupDatabase();
		if (ret.error) {
			setBackupError(formatError(ret.error));
		} else if (ret.data) {
			setBackupResult(ret.data);
		} else {
			setBackupError(t("Backup Failed"));
		}
		setBackupLoading(false);
		await queryClient.invalidateQueries({ queryKey: DATABASE_INFO_KEY });
		await queryClient.invalidateQueries({ queryKey: DATABASE_BACKUPS_KEY });
	}, [formatError, queryClient, t]);

	const handleDeleteBackup = React.useCallback(async (): Promise<void> => {
		const fileName = effectiveSelectedBackup;
		if (!fileName) {
			return;
		}
		setDeleteConfirmOpen(false);
		setDeleteLoading(true);
		setDeleteResult("");
		setDeleteError("");
		const ret = await smartdnsServer.DeleteDatabaseBackup(fileName);
		if (ret.error) {
			setDeleteError(formatError(ret.error));
		} else {
			setDeleteResult(t("Backup deleted: {{file}}", { file: fileName }));
		}
		setDeleteLoading(false);
		await queryClient.invalidateQueries({ queryKey: DATABASE_BACKUPS_KEY });
	}, [effectiveSelectedBackup, formatError, queryClient, t]);

	const handleCleanup = React.useCallback(async (): Promise<void> => {
		setConfirmOpen(false);
		setCleanupLoading(true);
		setCleanupResult(null);
		setCleanupError("");
		const ret = await smartdnsServer.CleanupDatabase(retentionDays);
		if (ret.error) {
			setCleanupError(formatError(ret.error));
		} else if (ret.data) {
			setCleanupResult(ret.data);
		} else {
			setCleanupError(t("Cleanup Failed"));
		}
		setCleanupLoading(false);
		await queryClient.invalidateQueries({ queryKey: DATABASE_INFO_KEY });
	}, [formatError, queryClient, retentionDays, t]);

	const handleRecalculate = React.useCallback(async (): Promise<void> => {
		setRecalcConfirmOpen(false);
		setRecalcLoading(true);
		setRecalcResult(null);
		setRecalcError("");
		const ret = await smartdnsServer.RecalculateDatabaseStatistics();
		if (ret.error) {
			setRecalcError(formatError(ret.error));
		} else if (ret.data) {
			setRecalcResult(ret.data);
		} else {
			setRecalcError(t("Recalculate Failed"));
		}
		setRecalcLoading(false);
		await queryClient.invalidateQueries({ queryKey: DATABASE_INFO_KEY });
	}, [formatError, queryClient, t]);

	const handleVacuum = React.useCallback(async (): Promise<void> => {
		setVacuumLoading(true);
		setVacuumResult(null);
		setVacuumError("");
		const ret = await smartdnsServer.VacuumDatabase();
		if (ret.error) {
			setVacuumError(formatError(ret.error));
		} else if (ret.data) {
			setVacuumResult(ret.data);
		} else {
			setVacuumError(t("Compact Failed"));
		}
		setVacuumLoading(false);
		await queryClient.invalidateQueries({ queryKey: DATABASE_INFO_KEY });
	}, [formatError, queryClient, t]);

	let dbDir = ".";
	if (info?.db_path) {
		const idx = info.db_path.lastIndexOf("/");
		if (idx > 0) {
			dbDir = info.db_path.slice(0, idx);
		}
	}

	const restoreFileName = effectiveSelectedBackup || "backup-YYYYMMDDHHMM.db";

	return (
		<Stack spacing={3}>
			<Card>
				<CardHeader
					title={t("Database Maintenance")}
					subheader={t("Database maintenance description")}
					action={
						<Tooltip title={t("Refresh")}>
							<span>
								<IconButton
									aria-label={t("Refresh")}
									sx={{
										border: 1,
										borderColor: "primary.main",
										color: "primary.main",
										"&:not(.Mui-disabled):hover": {
											borderColor: "primary.dark",
											backgroundColor: "primary.dark",
											color: "primary.contrastText",
										},
									}}
									onClick={() => {
										void refetchInfo();
										void refetchBackups();
									}}
									disabled={infoFetching || backupsFetching}
								>
									{infoFetching || backupsFetching ? (
										<CircularProgress size={20} color="inherit" />
									) : (
										<RefreshOutlined />
									)}
								</IconButton>
							</span>
						</Tooltip>
					}
				/>
				<Divider />
				<CardContent>
					{infoError ? (
						<Alert severity="error">{formatError(infoError)}</Alert>
					) : info ? (
						<Grid container spacing={2}>
							<Grid size={{ xs: 12, md: 6 }}>
								<Stack direction="row" spacing={1.5} alignItems="center">
									<StorageOutlined color="action" />
									<Box sx={{ minWidth: 0 }}>
										<Typography variant="caption" color="text.secondary">
											{t("Database Path")}
										</Typography>
										<Typography variant="body2" sx={{ fontFamily: "monospace", wordBreak: "break-all" }}>
											{info.db_path}
										</Typography>
									</Box>
								</Stack>
							</Grid>
							<Grid size={{ xs: 6, md: 3 }}>
								<Typography variant="caption" color="text.secondary">
									{t("Records")}
								</Typography>
								<Typography variant="h6">{info.record_count.toLocaleString()}</Typography>
							</Grid>
							<Grid size={{ xs: 6, md: 3 }}>
								<Typography variant="caption" color="text.secondary">
									{t("Database Size")}
								</Typography>
								<Tooltip title={`${info.db_size.toLocaleString()} B`}>
									<Typography variant="h6" component="div">
										{size2str(info.db_size)}
									</Typography>
								</Tooltip>
							</Grid>
						</Grid>
					) : (
						<CircularProgress size={24} />
					)}
				</CardContent>
			</Card>

			<Grid container spacing={3}>
				<Grid size={{ xs: 12, lg: 4 }}>
					<Card sx={{ height: "100%", display: "flex", flexDirection: "column" }}>
						<CardHeader
							title={t("Backup Database")}
							subheader={t("Backup database description")}
						/>
						<Divider />
						<CardContent sx={{ flex: "1 1 auto" }}>
							<Stack spacing={2}>
								{backupsError ? (
									<Alert severity="error">{formatError(backupsError)}</Alert>
								) : (
									<FormControl fullWidth size="small" disabled={backupLoading || deleteLoading || backupsFetching}>
										<InputLabel id="database-backup-select-label">{t("Backup Files")}</InputLabel>
										<Select
											labelId="database-backup-select-label"
											label={t("Backup Files")}
											value={effectiveSelectedBackup}
											onChange={(event) => {
												setSelectedBackup(event.target.value);
											}}
											renderValue={(value) => {
												if (!value) {
													return t("No backups found");
												}
												const backup = backupList.find((item) => item.file_name === value);
												return backup ? `${backup.file_name} (${size2str(backup.file_size)})` : value;
											}}
										>
											{backupList.length === 0 ? (
												<MenuItem value="" disabled>
													{t("No backups found")}
												</MenuItem>
											) : (
												backupList.map((backup) => (
													<MenuItem key={backup.file_name} value={backup.file_name}>
														{`${backup.file_name} (${size2str(backup.file_size)})`}
													</MenuItem>
												))
											)}
										</Select>
									</FormControl>
								)}
								{backupError ? <Alert severity="error">{backupError}</Alert> : null}
								{backupResult ? (
									<Alert severity="success" sx={{ wordBreak: "break-all" }}>
										{t("Backup created: {{path}} ({{size}})", {
											path: backupResult.file_path,
											size: size2str(backupResult.file_size),
										})}
									</Alert>
								) : null}
								{deleteError ? <Alert severity="error">{deleteError}</Alert> : null}
								{deleteResult ? <Alert severity="success">{deleteResult}</Alert> : null}
							</Stack>
						</CardContent>
						<Divider />
						<CardActions sx={{ justifyContent: "flex-end", flexWrap: "wrap", gap: 1 }}>
							<Button
								variant="outlined"
								sx={PRIMARY_OUTLINED_SX}
								startIcon={backupLoading ? <CircularProgress size={16} color="inherit" /> : <BackupOutlined />}
								onClick={() => {
									void handleBackup();
								}}
								disabled={backupLoading || deleteLoading}
							>
								{t("Backup Database")}
							</Button>
							<Button
								variant="outlined"
								color="error"
								sx={ERROR_OUTLINED_SX}
								startIcon={deleteLoading ? <CircularProgress size={16} color="inherit" /> : <DeleteOutlined />}
								onClick={() => {
									setDeleteConfirmOpen(true);
								}}
								disabled={deleteLoading || backupLoading || !effectiveSelectedBackup}
							>
								{t("Delete")}
							</Button>
							<Button
								variant="outlined"
								sx={PRIMARY_OUTLINED_SX}
								startIcon={<RestoreOutlined />}
								onClick={() => {
									setRestoreDialogOpen(true);
								}}
							>
								{t("Restore")}
							</Button>
						</CardActions>
					</Card>
				</Grid>

				<Grid size={{ xs: 12, lg: 4 }}>
					<Card sx={{ height: "100%", display: "flex", flexDirection: "column" }}>
						<CardHeader
							title={
								<Stack direction="row" spacing={0.5} alignItems="center">
									<span>{t("Cleanup Old Records")}</span>
									<Tooltip
										title={t("Cleanup old records retention note")}
										arrow
										slotProps={{ tooltip: { sx: { maxWidth: 260 } } }}
									>
										<HelpOutline sx={{ fontSize: 16, color: "text.secondary", cursor: "help" }} />
									</Tooltip>
								</Stack>
							}
							subheader={t("Cleanup old records description")}
						/>
						<Divider />
						<CardContent sx={{ flex: "1 1 auto" }}>
							<Stack spacing={2}>
								<FormControl size="small" sx={{ minWidth: 160 }} disabled={cleanupLoading}>
									<InputLabel id="database-retention-days-label">{t("Retention Period")}</InputLabel>
									<Select
										labelId="database-retention-days-label"
										label={t("Retention Period")}
										value={retentionDays}
										onChange={(event) => {
											setRetentionDays(Number(event.target.value) as RetentionDays);
										}}
									>
										<MenuItem value={7}>{t("7 Days")}</MenuItem>
										<MenuItem value={14}>{t("14 Days")}</MenuItem>
										<MenuItem value={21}>{t("21 Days")}</MenuItem>
									</Select>
								</FormControl>
								{cleanupError ? <Alert severity="error">{cleanupError}</Alert> : null}
								{cleanupResult ? (
									<Alert severity="success">
										{cleanupResult.deleted_total_count === 0
											? t("No old records were deleted.")
											: t(
													"Deleted {{total}} old records (domain: {{domain}}, hourly: {{hourly}}, daily: {{daily}})",
													{
														total: cleanupResult.deleted_total_count.toLocaleString(),
														domain: cleanupResult.deleted_domain_count.toLocaleString(),
														hourly: cleanupResult.deleted_hourly_count.toLocaleString(),
														daily: cleanupResult.deleted_daily_count.toLocaleString(),
													}
												)}
									</Alert>
								) : null}
								{recalcError ? <Alert severity="error">{recalcError}</Alert> : null}
								{recalcResult ? (
									<Alert severity="success">
										{t(
											"Statistics recalculated: {{total}} queries, {{blocked}} blocked, {{failed}} failed. Hourly/daily totals and top lists refreshed.",
											{
												total: recalcResult.total_query_count.toLocaleString(),
												blocked: recalcResult.blocked_query_count.toLocaleString(),
												failed: recalcResult.failed_query_count.toLocaleString(),
											}
										)}
									</Alert>
								) : null}
							</Stack>
						</CardContent>
						<Divider />
						<CardActions sx={{ justifyContent: "flex-end", flexWrap: "wrap", gap: 1 }}>
							<Button
								variant="outlined"
								sx={PRIMARY_OUTLINED_SX}
								startIcon={
									recalcLoading ? <CircularProgress size={16} color="inherit" /> : <CalculateOutlined />
								}
								onClick={() => {
									setRecalcConfirmOpen(true);
								}}
								disabled={recalcLoading || cleanupLoading}
							>
								{t("Recalculate Statistics")}
							</Button>
							<Button
								variant="outlined"
								color="error"
								sx={ERROR_OUTLINED_SX}
								startIcon={
									cleanupLoading ? <CircularProgress size={16} color="inherit" /> : <DeleteSweepOutlined />
								}
								onClick={() => {
									setConfirmOpen(true);
								}}
								disabled={cleanupLoading || recalcLoading}
							>
								{t("Delete Records")}
							</Button>
						</CardActions>
					</Card>
				</Grid>

				<Grid size={{ xs: 12, lg: 4 }}>
					<Card sx={{ height: "100%", display: "flex", flexDirection: "column" }}>
						<CardHeader
							title={
								<Stack direction="row" spacing={0.5} alignItems="center">
									<span>{t("Compact Database")}</span>
									<Tooltip
										title={t("Compacting after deleting old records can reduce the database file size")}
										arrow
										slotProps={{ tooltip: { sx: { maxWidth: 260 } } }}
									>
										<HelpOutline sx={{ fontSize: 16, color: "text.secondary", cursor: "help" }} />
									</Tooltip>
								</Stack>
							}
							subheader={t("Compact database description")}
						/>
						<Divider />
						<CardContent sx={{ flex: "1 1 auto" }}>
							{vacuumError ? <Alert severity="error">{vacuumError}</Alert> : null}
							{vacuumResult ? (
								<Alert severity="success">
									{t("Database compacted: {{before}} → {{after}} (reclaimed {{reclaimed}})", {
										before: size2str(vacuumResult.size_before),
										after: size2str(vacuumResult.size_after),
										reclaimed: size2str(vacuumResult.reclaimed),
									})}
								</Alert>
							) : null}
						</CardContent>
						<Divider />
						<CardActions sx={{ justifyContent: "flex-end" }}>
							<Button
								variant="outlined"
								sx={PRIMARY_OUTLINED_SX}
								startIcon={
									vacuumLoading ? <CircularProgress size={16} color="inherit" /> : <CompressOutlined />
								}
								onClick={() => {
									void handleVacuum();
								}}
								disabled={vacuumLoading}
							>
								{t("Compact Database")}
							</Button>
						</CardActions>
					</Card>
				</Grid>
			</Grid>

			<Dialog
				open={confirmOpen}
				onClose={() => {
					setConfirmOpen(false);
				}}
			>
				<DialogTitle>{t("Cleanup Old Records")}</DialogTitle>
				<DialogContent>
					<DialogContentText>
						{t("Delete database records older than {{days}} days? This cannot be undone.", {
							days: retentionDays,
						})}
					</DialogContentText>
				</DialogContent>
				<DialogActions>
					<Button
						variant="outlined"
						sx={PRIMARY_OUTLINED_SX}
						onClick={() => {
							setConfirmOpen(false);
						}}
					>
						{t("Cancel")}
					</Button>
					<Button
						color="error"
						variant="outlined"
						sx={ERROR_OUTLINED_SX}
						onClick={() => {
							void handleCleanup();
						}}
					>
						{t("Delete")}
					</Button>
				</DialogActions>
			</Dialog>

			<Dialog
				open={recalcConfirmOpen}
				onClose={() => {
					setRecalcConfirmOpen(false);
				}}
				maxWidth="sm"
				fullWidth
			>
				<DialogTitle>{t("Recalculate Statistics")}</DialogTitle>
				<DialogContent>
					<Alert severity="warning">
						{t(
							"Recalculate statistics will rescan all current query records, recalculate total queries, blocked queries and failed queries, and rebuild hourly/daily statistics and top domain/client lists. Existing statistics will be overwritten. This action cannot be undone. Continue?"
						)}
					</Alert>
				</DialogContent>
				<DialogActions>
					<Button
						variant="outlined"
						sx={PRIMARY_OUTLINED_SX}
						onClick={() => {
							setRecalcConfirmOpen(false);
						}}
					>
						{t("Cancel")}
					</Button>
					<Button
						variant="outlined"
						sx={PRIMARY_OUTLINED_SX}
						onClick={() => {
							void handleRecalculate();
						}}
						disabled={recalcLoading}
					>
						{t("Confirm Recalculate")}
					</Button>
				</DialogActions>
			</Dialog>

			<Dialog
				open={deleteConfirmOpen}
				onClose={() => {
					setDeleteConfirmOpen(false);
				}}
			>
				<DialogTitle>{t("Delete Backup")}</DialogTitle>
				<DialogContent>
					<DialogContentText sx={{ wordBreak: "break-all" }}>
						{t("Delete backup file {{file}}? This cannot be undone.", {
							file: effectiveSelectedBackup,
						})}
					</DialogContentText>
				</DialogContent>
				<DialogActions>
					<Button
						variant="outlined"
						sx={PRIMARY_OUTLINED_SX}
						onClick={() => {
							setDeleteConfirmOpen(false);
						}}
					>
						{t("Cancel")}
					</Button>
					<Button
						color="error"
						variant="outlined"
						sx={ERROR_OUTLINED_SX}
						onClick={() => {
							void handleDeleteBackup();
						}}
						disabled={!effectiveSelectedBackup || deleteLoading}
					>
						{t("Delete")}
					</Button>
				</DialogActions>
			</Dialog>

			<Dialog
				open={restoreDialogOpen}
				onClose={() => {
					setRestoreDialogOpen(false);
				}}
				maxWidth="sm"
				fullWidth
			>
				<DialogTitle>{t("Restore Database")}</DialogTitle>
				<DialogContent>
					<Stack spacing={2}>
						<Alert severity="warning">
							{t("Automatic restore is not implemented yet. Follow these steps to restore manually:")}
						</Alert>
						<Box component="ol" sx={{ pl: 2.5, m: 0, "& li": { mb: 1 } }}>
							<li>
								{t(
									"Stop the SmartDNS service (or stop the running container) so the database is closed and no longer written to."
								)}
							</li>
							<li>{t("Go to the database directory: {{dir}}", { dir: dbDir })}</li>
							<li>{t("Back up the current smartdns.db before replacing it.")}</li>
							<li>{t("Copy the selected backup file over smartdns.db.")}</li>
							<li>{t("Delete the old smartdns.db-wal and smartdns.db-shm files.")}</li>
							<li>
								{t(
									"Start the SmartDNS service, sign in again, and verify the database information on this page."
								)}
							</li>
						</Box>
						<Box
							component="pre"
							sx={{
								m: 0,
								p: 1.5,
								borderRadius: 1,
								bgcolor: "action.hover",
								overflowX: "auto",
								fontFamily: "monospace",
								fontSize: 13,
							}}
						>
							{`cd ${dbDir}\ncp smartdns.db smartdns.db.bak\ncp ${restoreFileName} smartdns.db\nrm -f smartdns.db-wal smartdns.db-shm`}
						</Box>
					</Stack>
				</DialogContent>
				<DialogActions>
					<Button
						variant="outlined"
						sx={PRIMARY_OUTLINED_SX}
						onClick={() => {
							setRestoreDialogOpen(false);
						}}
					>
						{t("Close")}
					</Button>
				</DialogActions>
			</Dialog>
		</Stack>
	);
}

export function DatabaseMaintenancePanel(): React.JSX.Element {
	return (
		<QueryClientProvider client={queryClient}>
			<DatabaseMaintenancePanelInner />
		</QueryClientProvider>
	);
}
