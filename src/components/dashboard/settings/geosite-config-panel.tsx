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
	Typography,
} from "@mui/material";
import { HintTooltip } from "@/components/common/hint-tooltip";
import { ConfigEditor } from "@/components/common/config-editor";
import { smartdnsServer, type GeositeFileInfo } from "@/lib/backend/server";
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
const geositeFileKey = (tag: string) => ["geosite", "file", tag];

/** Build 3-line header comment for the editor display */
function buildFileHeader(fileInfo?: { path: string; size: number; modified: string; lineCount?: number }): string {
	if (!fileInfo) return "";
	let localTime = fileInfo.modified;
	if (fileInfo.modified.endsWith("Z")) {
		const d = new Date(fileInfo.modified);
		if (!Number.isNaN(d.getTime())) {
			const pad = (n: number) => String(n).padStart(2, "0");
			localTime = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
		}
	}
	return `# ${fileInfo.path}\n# ${fileInfo.lineCount ?? 0} lines | ${fileInfo.size} bytes\n# ${localTime}\n`;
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

	const files = useMemo(() => (listData?.data ?? []).toSorted((a, b) => a.name.localeCompare(b.name)), [listData?.data]);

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

	const {
		data: fileData,
		isLoading: fileLoading,
	} = useQuery({
		queryKey: geositeFileKey(selectedFile),
		queryFn: () => smartdnsServer.GetGeositeFile(selectedFile),
		enabled: !!selectedFile && currentFile?.source !== "remote" || (!!selectedFile && !!(currentFile as GeositeFileInfo | undefined)?.cache_path),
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
		if (!selectedFile || !currentFile) return;
		if (currentFile.source === "remote" && !currentFile.cache_path) {
			setContent(`# ${currentFile.name}\n# ${t("Remote file - no cached data, click Update to download")}\n# URL: ${currentFile.path}\n`);
		}
	}, [selectedFile, currentFile, t]);

	const isRemote = currentFile?.source === "remote";
	const isModified = content !== rawServerContent && rawServerContent !== "";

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

		if (isRemote) {
			const { error: dlErr } = await smartdnsServer.DownloadGeositeFile(currentFile.name);
			if (dlErr) {
				setDownloading(false);
				setUpdateMsg(dlErr?.toString() ?? t("Failed to download geosite files"));
				return;
			}
		}

		// Invalidate query to refetch file content
		await queryClient.invalidateQueries({ queryKey: geositeFileKey(currentFile.name) });
		setDownloading(false);
		setUpdateMsg(t("Update completed successfully."));
		setTimeout(() => setUpdateMsg(""), 5000);
	}, [currentFile, isRemote, queryClient, t]);

	const handleSave = React.useCallback(async () => {
		if (!currentFile) return;
		const rawContent = stripFileHeader(content);
		const empty = rawContent.split("\n").every((line) => !line.trim() || line.trim().startsWith("#"));
		if (empty && !window.confirm(t("Save an empty Geosite list? This removes its domain rules."))) return;
		setSaving(true);
		setError("");
		const { error } = await smartdnsServer.SaveGeositeFile(currentFile.name, rawContent, empty);
		setSaving(false);
		if (error) {
			setError(error?.toString() ?? t("Failed to save file"));
			return;
		}
		smartdnsServer.FlushCache();
		queryClient.invalidateQueries({ queryKey: geositeFileKey(currentFile.name) });
		setSaved(true);
		setTimeout(() => setSaved(false), 3000);
	}, [currentFile, content, queryClient, t]);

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
					<Stack direction="row" flexWrap="wrap" useFlexGap gap={2} alignItems="center">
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
								TransitionComponent={Fade}
								TransitionProps={{ timeout: 600 }}
								placement="top"
							>
								<Stack spacing={1} direction="row" alignItems="center" sx={{ minWidth: 0, flexWrap: "wrap" }} useFlexGap>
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
							{!fileLoading && content && (
								<Typography variant="body2" color="text.secondary" sx={{ ml: { xs: 0, sm: "auto" } }}>
									{content.split("\n").length - 3} {t("lines")}
								</Typography>
							)}
						</Stack>
					)}
				</Stack>
				<Divider sx={{ mb: 2, flexShrink: 0 }} />
				{fileLoading ? (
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
				<Alert severity="error" sx={{ mx: 2 }}>
					{error || listError?.message}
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
