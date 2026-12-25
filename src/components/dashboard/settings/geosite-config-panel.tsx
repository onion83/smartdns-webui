"use client";

import React, { useCallback, useMemo } from "react";
import Stack from "@mui/material/Stack";
import {
	Alert,
	Box,
	Button,
	Card,
	CardActions,
	CardContent,
	Chip,
	CircularProgress,
	Divider,
	Fade,
	FormControl,
	InputLabel,
	MenuItem,
	Select,
	type SelectChangeEvent,
	Tooltip,
	Typography,
} from "@mui/material";
import { HintTooltip } from "@/components/common/hint-tooltip";
import { ConfigEditor } from "@/components/common/config-editor";
import { smartdnsServer } from "@/lib/backend/server";
import { SaveOutlined, RefreshOutlined, CloudDownloadOutlined } from "@mui/icons-material";
import { useTranslation } from "react-i18next";
import { useQuery, useQueryClient, QueryClient, QueryClientProvider } from "@tanstack/react-query";

const queryClient = new QueryClient({
	defaultOptions: {
		queries: {
			refetchOnWindowFocus: false,
			gcTime: 0,
			retry: false,
		},
	},
});

const GEOSITE_LIST_KEY = ["geosite", "list"];
const GEOSITE_DB_TAG = "geosite.dat*";
const geositeFileKey = (tag: string) => ["geosite", "file", tag];

/** Format an ISO 8601 UTC timestamp as local YYYY-MM-DD HH:MM:SS */
function formatLocalTime(iso: string): string {
	if (!iso) return "-";
	if (iso.endsWith("Z")) {
		const d = new Date(iso);
		if (!Number.isNaN(d.getTime())) {
			const pad = (n: number) => String(n).padStart(2, "0");
			return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
		}
	}
	return iso;
}

function formatBytes(bytes: number): string {
	if (!bytes) return "0 B";
	const units = ["B", "KiB", "MiB", "GiB"];
	let value = bytes;
	let unit = 0;
	while (value >= 1024 && unit < units.length - 1) {
		value /= 1024;
		unit++;
	}
	return `${value.toFixed(unit === 0 ? 0 : 2)} ${units[unit]}`;
}

/** Build 3-line header comment for the editor display */
function buildFileHeader(fileInfo?: { path: string; size: number; modified: string; lineCount?: number }): string {
	if (!fileInfo) return "";
	return `# ${fileInfo.path}\n# ${fileInfo.lineCount ?? 0} lines | ${fileInfo.size} bytes\n# ${formatLocalTime(fileInfo.modified)}\n`;
}

/** Strip the 3-line header (lines starting with # containing metadata) from editor content */
function stripFileHeader(text: string): string {
	const lines = text.split("\n");
	let stripCount = 0;
	for (const line of lines) {
		if (stripCount >= 3) break;
		const trimmed = line.trim();
		if (
			trimmed.startsWith("#") &&
			(/^#\s*\//.test(trimmed) || /^#\s*\d+\s*lines\s*\|/.test(trimmed) || /^#\s*\d{4}-/.test(trimmed))
		) {
			stripCount++;
		} else {
			break;
		}
	}
	return stripCount > 0 ? lines.slice(stripCount).join("\n") : text;
}

function GeositeConfigPanelInner(): React.JSX.Element {
	const { t } = useTranslation();
	const queryClient = useQueryClient();

	const {
		data: listData,
		isLoading: listLoading,
		error: listError,
	} = useQuery({
		queryKey: GEOSITE_LIST_KEY,
		queryFn: () => smartdnsServer.GetGeositeList(),
	});

	const geositeDb = listData?.geosite_db;
	const files = useMemo(() => {
		const list = (listData?.data ?? []).toSorted((a, b) => a.name.localeCompare(b.name));
		if (!geositeDb?.configured) return list;
		return [
			...list,
			{
				name: GEOSITE_DB_TAG,
				path: geositeDb.url || geositeDb.path || "",
				source: "remote" as const,
				url: geositeDb.url,
				cache_path: geositeDb.path,
			},
		];
	}, [listData?.data, geositeDb]);

	const [selectedFile, setSelectedFile] = React.useState("");
	const [content, setContent] = React.useState("");
	const [saving, setSaving] = React.useState(false);
	const [saved, setSaved] = React.useState(false);
	const [error, setError] = React.useState("");
	const [downloading, setDownloading] = React.useState(false);
	const [updateMsg, setUpdateMsg] = React.useState("");
	const [copyTooltipOpen, setCopyTooltipOpen] = React.useState(false);
	const copyTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

	const handleCopyPath = useCallback(async (path: string) => {
		try {
			await navigator.clipboard.writeText(path);
			setCopyTooltipOpen(true);
			if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
			copyTimerRef.current = setTimeout(() => setCopyTooltipOpen(false), 2000);
		} catch {
			// fallback for older browsers
			const ta = document.createElement("textarea");
			ta.value = path;
			ta.style.position = "fixed";
			ta.style.opacity = "0";
		document.body.append(ta);
		ta.select();
		document.execCommand("copy");
		ta.remove();
			setCopyTooltipOpen(true);
			if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
			copyTimerRef.current = setTimeout(() => setCopyTooltipOpen(false), 2000);
		}
	}, []);

	// Query for file content
	const currentFile = files.find((f) => f.name === selectedFile);
	const isGeositeDb = selectedFile === GEOSITE_DB_TAG;

	const {
		data: fileData,
		isLoading: fileLoading,
	} = useQuery({
		queryKey: geositeFileKey(selectedFile),
		queryFn: () => smartdnsServer.GetGeositeFile(selectedFile),
		enabled: !!selectedFile && !isGeositeDb && (currentFile?.source !== "remote" || !!currentFile?.cache_path),
	});

	// Sync content from query result
	const rawServerContent = fileData?.data
		? buildFileHeader({
				path: fileData.data.file_info?.path ?? fileData.data.path ?? "",
				size: fileData.data.file_info?.size ?? 0,
				modified: fileData.data.file_info?.modified ?? "",
				lineCount: fileData.data.content ? fileData.data.content.split("\n").length : 0,
			}) + fileData.data.content
		: "";

	React.useEffect(() => {
		if (rawServerContent) {
			setContent(rawServerContent);
		}
	}, [rawServerContent]);

	// For remote files without cache, show placeholder
	React.useEffect(() => {
		if (!selectedFile || !currentFile || isGeositeDb) return;
		if (currentFile.source === "remote" && !currentFile.cache_path) {
			setContent(`# ${currentFile.name}\n# ${t("Remote file - no cached data, click Update to download")}\n# URL: ${currentFile.path}\n`);
		}
	}, [selectedFile, currentFile, isGeositeDb, t]);

	const isRemote = isGeositeDb || currentFile?.source === "remote";
	const isModified = !isGeositeDb && content !== rawServerContent && rawServerContent !== "";

	const handleFileChange = React.useCallback(
		(event: SelectChangeEvent) => {
			setSelectedFile(event.target.value);
			setSaved(false);
			setError("");
			setUpdateMsg("");
		},
		[],
	);

	const handleReloadFile = React.useCallback(async () => {
		if (!currentFile) return;
		setDownloading(true);
		setError("");
		setUpdateMsg("");

		let updated = true;
		if (isGeositeDb) {
			const { error: dlErr, data: dlData } = await smartdnsServer.DownloadGeositeFile(GEOSITE_DB_TAG);
			if (dlErr) {
				setDownloading(false);
				setError(dlErr?.toString() ?? t("Failed to download geosite files"));
				return;
			}
			updated = dlData?.updated ?? true;
			await queryClient.invalidateQueries({ queryKey: GEOSITE_LIST_KEY });
		} else if (isRemote) {
			const { error: dlErr } = await smartdnsServer.DownloadGeositeFile(currentFile.name);
			if (dlErr) {
				setDownloading(false);
				setError(dlErr?.toString() ?? t("Failed to download geosite files"));
				return;
			}
		}

		// Invalidate query to refetch file content
		if (!isGeositeDb) {
			await queryClient.invalidateQueries({ queryKey: geositeFileKey(currentFile.name) });
		}
		setDownloading(false);
		setUpdateMsg(updated ? t("Update completed successfully.") : t("No changes detected."));
		setTimeout(() => setUpdateMsg(""), 5000);
	}, [currentFile, isGeositeDb, isRemote, queryClient, t]);

	const handleSave = React.useCallback(async () => {
		if (!currentFile || isGeositeDb) return;
		const rawContent = stripFileHeader(content);
		setSaving(true);
		setError("");
		const { error } = await smartdnsServer.SaveGeositeFile(currentFile.name, rawContent);
		setSaving(false);
		if (error) {
			setError(error?.toString() ?? t("Failed to save file"));
			return;
		}
		smartdnsServer.FlushCache();
		queryClient.invalidateQueries({ queryKey: geositeFileKey(currentFile.name) });
		setSaved(true);
		setTimeout(() => setSaved(false), 3000);
	}, [currentFile, isGeositeDb, content, queryClient, t]);

	const handleReset = React.useCallback(() => {
		setContent(rawServerContent);
		setSaved(false);
		setError("");
	}, [rawServerContent]);

	return (
		<Card sx={{ display: "flex", flexDirection: "column", height: "calc(100vh - 120px)" }}>
			<CardContent sx={{ flex: 1, overflow: "hidden", display: "flex", flexDirection: "column", pb: "12px" }}>
				<Stack spacing={2} sx={{ mb: 2, flexShrink: 0 }}>
					<Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
						{t("Geosite Data Files")}
					</Typography>
					{listLoading ? (
						<Stack sx={{ alignItems: "center", py: 4 }}>
							<CircularProgress size={32} />
						</Stack>
					) : (
					<Stack direction="row" useFlexGap sx={{ flexWrap: "wrap", gap: 2, alignItems: "center" }}>
						<FormControl size="small" sx={{ minWidth: { xs: "100%", sm: 240 } }}>
								<InputLabel>{t("Select file...")}</InputLabel>
								<Select value={selectedFile} label={t("Select file...")} onChange={handleFileChange}>
									{files.map((file) => (
										<MenuItem key={file.name} value={file.name}>
											{file.name}
										</MenuItem>
									))}
								</Select>
							</FormControl>
						{currentFile && (
							<HintTooltip
								title={t("Original address copied")}
								open={copyTooltipOpen}
								placement="top"
							 slots={{ transition: Fade }} slotProps={{ transition: { timeout: 600 } }}>
								<Stack spacing={1} direction="row" sx={{ minWidth: 0, flexWrap: "wrap", alignItems: "center" }} useFlexGap>
									<Chip
										label={currentFile.source === "local" ? t("Local") : t("Remote")}
										size="small"
										color={currentFile.source === "local" ? "success" : "warning"}
										variant="outlined"
										onClick={() => handleCopyPath(currentFile.path)}
										sx={{ cursor: "pointer" }}
									/>
									<Typography
										variant="caption"
										color="text.secondary"
										sx={{
											display: { xs: "none", sm: "block" },
											minWidth: 0,
											maxWidth: 400,
											overflow: "hidden",
											textOverflow: "ellipsis",
											whiteSpace: "nowrap",
											cursor: "pointer",
											"&:hover": { color: "primary.main" },
										}}
										onClick={() => handleCopyPath(currentFile.path)}
									>
										{currentFile.path}
									</Typography>
								</Stack>
							</HintTooltip>
						)}
							{isRemote && selectedFile && (
								<Button
									size="small"
									variant="contained"
									startIcon={downloading ? <CircularProgress size={16} color="inherit" /> : <CloudDownloadOutlined />}
									onClick={handleReloadFile}
									disabled={downloading}
									sx={{ flexShrink: 0 }}
								>
									{t("Update")}
								</Button>
							)}
							{!fileLoading && !isGeositeDb && content && (
								<Typography variant="body2" color="text.secondary" sx={{ ml: { xs: 0, sm: "auto" } }}>
									{content.split("\n").length - 3} {t("lines")}
								</Typography>
							)}
						</Stack>
					)}
				</Stack>
				{isGeositeDb && geositeDb && (
					<Stack spacing={1} sx={{ mb: 2, flexShrink: 0 }}>
						<Stack direction="row" useFlexGap sx={{ flexWrap: "wrap", gap: 3 }}>
							<Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
								<Typography variant="body2" color="text.secondary">
									{t("Last updated")}:
								</Typography>
								<Typography variant="body2" sx={{ fontWeight: 600 }}>
									{formatLocalTime(geositeDb.modified)}
								</Typography>
							</Stack>
							<Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
								<Typography variant="body2" color="text.secondary">
									{t("Original entries")}:
								</Typography>
								<Typography variant="body2" sx={{ fontWeight: 600 }}>
									{geositeDb.total_rules.toLocaleString()}
								</Typography>
							</Stack>
							<Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
								<Typography variant="body2" color="text.secondary">
									{t("Original groups")}:
								</Typography>
								<Typography variant="body2" sx={{ fontWeight: 600 }}>
									{geositeDb.total_groups.toLocaleString()}
								</Typography>
							</Stack>
							<Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
								<Typography variant="body2" color="text.secondary">
									{t("File size")}:
								</Typography>
								<Typography variant="body2" sx={{ fontWeight: 600 }} title={`${geositeDb.size} B`}>
									{formatBytes(geositeDb.size)}
								</Typography>
							</Stack>
						</Stack>
						<Stack direction="row" useFlexGap sx={{ flexWrap: "wrap", gap: 3 }}>
							<Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
								<Typography variant="body2" color="text.secondary">
									{t("Loaded entries")}:
								</Typography>
								<Typography variant="body2" sx={{ fontWeight: 600 }}>
									{geositeDb.rule_count.toLocaleString()}
								</Typography>
							</Stack>
							<Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
								<Typography variant="body2" color="text.secondary">
									{t("Loaded groups")}:
								</Typography>
								<Typography variant="body2" sx={{ fontWeight: 600 }}>
									{geositeDb.group_count.toLocaleString()}
								</Typography>
							</Stack>
							<Tooltip title={t("Process RSS (includes DNS cache and other modules)")}>
								<Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
									<Typography variant="body2" color="text.secondary">
										{t("Memory usage")}:
									</Typography>
									<Typography variant="body2" sx={{ fontWeight: 600 }} title={`${geositeDb.memory_rss} B`}>
										{formatBytes(geositeDb.memory_rss)}
									</Typography>
								</Stack>
							</Tooltip>
						</Stack>
					</Stack>
				)}
				<Divider sx={{ mb: 2, flexShrink: 0 }} />
				{isGeositeDb ? (
					<Stack sx={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
						<Typography variant="body2" color="text.secondary" sx={{ maxWidth: 520, textAlign: "center" }}>
							{t("Binary database is managed by geosite-db; click Update to check for changes and reload.")}
						</Typography>
					</Stack>
				) : fileLoading ? (
					<Stack sx={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
						<CircularProgress size={32} />
					</Stack>
				) : content ? (
					<Box sx={{ flex: 1, minHeight: 0 }}>
						<ConfigEditor content={content} onChange={setContent} readOnly={false} maxHeight="100%" minHeight="0" />
					</Box>
				) : null}
			</CardContent>
			{(error || listError) && (
				<Alert severity="error" sx={{ mx: 2, whiteSpace: "pre-wrap" }}>
					{(error || listError?.message || "")
						.replaceAll("; ", ";\n")
						.replaceAll(/line (\d+)/g, (_match, line: string) => `line ${line} (editor line ${Number(line) + 3})`)}
				</Alert>
			)}
			{updateMsg && (
				<Alert severity="success" sx={{ mx: 2 }}>
					{updateMsg}
				</Alert>
			)}
			{saved && (
				<Alert severity="success" sx={{ mx: 2 }}>
					{t("Configuration saved successfully.")}
				</Alert>
			)}
			{!isGeositeDb && (
				<>
					<Divider />
					<CardActions sx={{ justifyContent: "flex-end", px: 2 }}>
						<Button startIcon={<RefreshOutlined />} onClick={handleReset} disabled={fileLoading || !isModified}>
							{t("Reset")}
						</Button>
						<Button
							startIcon={<SaveOutlined />}
							variant="contained"
							onClick={handleSave}
							disabled={fileLoading || saving || !isModified}
						>
							{t("Save")}
						</Button>
					</CardActions>
				</>
			)}
		</Card>
	);
}

export function GeositeConfigPanel(): React.JSX.Element {
	return (
		<QueryClientProvider client={queryClient}>
			<GeositeConfigPanelInner />
		</QueryClientProvider>
	);
}
