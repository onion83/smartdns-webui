"use client";

import * as React from 'react';
import {
    Dialog, DialogTitle, DialogContent, DialogActions,
    Button, Table, TableBody, TableCell, TableContainer,
    TableHead, TableRow, TableSortLabel, Paper,
    CircularProgress, TextField, Pagination, Select, MenuItem, Box, IconButton, Checkbox,
    useMediaQuery, useTheme
} from '@mui/material';
import { CleaningServicesOutlined, CloseOutlined, DeleteOutlined, DeleteSweepOutlined, RestartAlt, SearchOutlined } from '@mui/icons-material';
import { HintTooltip } from '@/components/common/hint-tooltip';
import { getDomainTypeName } from '@/components/dashboard/query-log/domain-type';
import { useSnackbar } from 'notistack';
import { t } from 'i18next';
import { smartdnsServer } from '@/lib/backend/server';
import type { CachedDomainInfo } from '@/lib/backend/server';

interface CachedDomainsDialogProps {
    open: boolean;
    onClose: () => void;
}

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

export const CachedDomainsDialog = React.memo(function CachedDomainsDialog({ open, onClose }: CachedDomainsDialogProps): React.JSX.Element {
    const { enqueueSnackbar } = useSnackbar();
    const theme = useTheme();
    const compact = useMediaQuery(theme.breakpoints.down('md'));
    const [domainList, setDomainList] = React.useState<CachedDomainInfo[]>([]);
    const [loading, setLoading] = React.useState(false);
    const [order, setOrder] = React.useState<'asc' | 'desc'>('desc');
    const [orderBy, setOrderBy] = React.useState<'id' | 'domain' | 'qtype' | 'cached_time'>('id');
    const [searchInput, setSearchInput] = React.useState('');
    const [searchTerm, setSearchTerm] = React.useState('');
    const [deletingId, setDeletingId] = React.useState<number | null>(null);
    const [selectedIds, setSelectedIds] = React.useState<Set<number>>(() => new Set());
    const [batchDeleting, setBatchDeleting] = React.useState(false);
    const [flushing, setFlushing] = React.useState(false);
    const [page, setPage] = React.useState(1);
    const [rowsPerPage, setRowsPerPage] = React.useState(() => {
        const saved = localStorage.getItem('cachedDomainsRowsPerPage');
        const parsed = saved ? Number.parseInt(saved, 10) : 20;
        return [10, 20, 50, 100].includes(parsed) ? parsed : 20;
    });

    const playClickAnimation = React.useCallback((event: React.MouseEvent<HTMLElement>): void => {
        const element = event.currentTarget;
        for (const animation of element.getAnimations()) {
            if (animation.id === "click-pulse") {
                animation.cancel();
            }
        }
        element.animate(
            [
                { transform: "scale(1)" },
                { transform: "scale(0.94)" },
                { transform: "scale(1)" },
            ],
            { duration: 220, easing: "ease-in-out", id: "click-pulse" },
        );
    }, []);

    const handleClose = React.useCallback(() => {
        setSearchInput('');
        setSearchTerm('');
        onClose();
    }, [onClose]);

    React.useEffect(() => {
        if (!open) {
            setSearchInput('');
            setSearchTerm('');
        }
    }, [open]);

    React.useEffect(() => {
        localStorage.setItem('cachedDomainsRowsPerPage', rowsPerPage.toString());
    }, [rowsPerPage]);

    const handleSort = (property: typeof orderBy) => {
        const isAsc = orderBy === property && order === 'asc';
        setOrder(isAsc ? 'desc' : 'asc');
        setOrderBy(property);
    };

    const handleSearch = React.useCallback((): void => {
        setSearchTerm(searchInput.trim());
        setPage(1);
    }, [searchInput]);

    const handleResetSearch = React.useCallback((): void => {
        setSearchInput('');
        setSearchTerm('');
        setPage(1);
    }, []);

    const fetchDomains = React.useCallback(async () => {
        setLoading(true);
        try {
            const res = await smartdnsServer.GetCacheDomains();
            if (res.error) {
                enqueueSnackbar(t("Failed to load cache domains"), { variant: 'error' });
                handleClose();
                return;
            }
            setDomainList(res.data || []);
        } catch {
            enqueueSnackbar(t("Failed to load cache domains"), { variant: 'error' });
            handleClose();
        } finally {
            setLoading(false);
        }
    }, [enqueueSnackbar, handleClose]);

    React.useEffect(() => {
        if (open) {
            fetchDomains();
        }
    }, [open, fetchDomains]);

    const handleDelete = React.useCallback(async (item: CachedDomainInfo) => {
        setDeletingId(item.id);
        try {
            const res = await smartdnsServer.DeleteCacheDomain(item.domain, item.qtype);
            if (res.error) {
                enqueueSnackbar(t("Failed to delete cache domain"), { variant: 'error' });
                return;
            }
            enqueueSnackbar(t("Cache domain deleted"), { variant: 'success' });
            await fetchDomains();
        } catch {
            enqueueSnackbar(t("Failed to delete cache domain"), { variant: 'error' });
        } finally {
            setDeletingId(null);
        }
    }, [enqueueSnackbar, fetchDomains]);

    const handleCopyDomain = React.useCallback(async (domain: string) => {
        try {
            try {
                if (navigator.clipboard) {
                    await navigator.clipboard.writeText(domain);
                    enqueueSnackbar(t("Copied!"), { variant: "success" });
                    return;
                }
            } catch {
                // Fall back to execCommand when the Clipboard API is unavailable or denied.
            }
            const textarea = document.createElement("textarea");
            textarea.value = domain;
            textarea.setAttribute("readonly", "");
            textarea.contentEditable = "true";
            textarea.style.position = "fixed";
            textarea.style.top = "0";
            textarea.style.left = "-9999px";
            textarea.style.opacity = "0";
            document.body.append(textarea);

            const selection = window.getSelection();
            const range = document.createRange();
            range.selectNodeContents(textarea);
            selection?.removeAllRanges();
            selection?.addRange(range);
            textarea.focus();
            textarea.select();
            textarea.setSelectionRange(0, textarea.value.length);
            const copied = document.execCommand("copy");
            selection?.removeAllRanges();
            textarea.remove();
            if (!copied) {
                throw new Error("copy failed");
            }
            enqueueSnackbar(t("Copied!"), { variant: "success" });
        } catch {
            enqueueSnackbar(t("Copy failed"), { variant: "error" });
        }
    }, [enqueueSnackbar]);

    const sortedDomains = React.useMemo(() => {
        const searchLower = searchTerm.toLowerCase();
        const filtered = domainList.filter(item =>
            item.domain.toLowerCase().includes(searchLower) ||
            getDomainTypeName(item.qtype).toLowerCase().includes(searchLower) ||
            item.qtype.toString().includes(searchLower)
        );
        filtered.sort((a, b) => {
            if (orderBy === 'id') return order === 'asc' ? a.id - b.id : b.id - a.id;
            if (orderBy === 'domain') return order === 'asc' ? a.domain.localeCompare(b.domain) : b.domain.localeCompare(a.domain);
            if (orderBy === 'qtype') return order === 'asc' ? a.qtype - b.qtype : b.qtype - a.qtype;
            if (orderBy === 'cached_time') return order === 'asc' ? a.cached_time - b.cached_time : b.cached_time - a.cached_time;
            return 0;
        });
        return filtered;
    }, [domainList, order, orderBy, searchTerm]);

    const totalPages = React.useMemo(() => {
        return Math.max(1, Math.ceil(sortedDomains.length / rowsPerPage));
    }, [sortedDomains.length, rowsPerPage]);

    React.useEffect(() => {
        if (!loading && sortedDomains.length > 0 && page > totalPages) {
            setPage(totalPages);
        }
    }, [sortedDomains.length, page, rowsPerPage, totalPages, loading]);

    React.useEffect(() => {
        setPage(1);
    }, [searchTerm, order, orderBy, rowsPerPage]);

    const paginatedDomains = React.useMemo(() => {
        return sortedDomains.slice((page - 1) * rowsPerPage, page * rowsPerPage);
    }, [sortedDomains, page, rowsPerPage]);

    React.useEffect(() => {
        setSelectedIds(new Set());
    }, [open, searchTerm, order, orderBy, page, rowsPerPage, domainList]);

    const pageIds = React.useMemo(() => paginatedDomains.map(item => item.id), [paginatedDomains]);
    const allPageSelected = pageIds.length > 0 && pageIds.every(id => selectedIds.has(id));
    const somePageSelected = pageIds.some(id => selectedIds.has(id)) && !allPageSelected;

    const handleSelectAll = React.useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
        setSelectedIds(previous => {
            const next = new Set(previous);
            for (const id of pageIds) {
                if (event.target.checked) {
                    next.add(id);
                } else {
                    next.delete(id);
                }
            }
            return next;
        });
    }, [pageIds]);

    const handleSelectOne = React.useCallback((id: number, checked: boolean) => {
        setSelectedIds(previous => {
            const next = new Set(previous);
            if (checked) {
                next.add(id);
            } else {
                next.delete(id);
            }
            return next;
        });
    }, []);

    const handleBatchDelete = React.useCallback(async () => {
        const items = domainList
            .filter(item => selectedIds.has(item.id))
            .map(item => ({ domain: item.domain, qtype: item.qtype }));
        if (items.length === 0) {
            enqueueSnackbar(t("No cache selected"), { variant: 'warning' });
            return;
        }
        setBatchDeleting(true);
        try {
            const res = await smartdnsServer.DeleteCacheDomains(items);
            if (res.error) {
                enqueueSnackbar(t("Failed to delete cache domains"), { variant: 'error' });
                return;
            }
            enqueueSnackbar(t("Cache domains deleted"), { variant: 'success' });
            setSelectedIds(new Set());
            await fetchDomains();
        } catch {
            enqueueSnackbar(t("Failed to delete cache domains"), { variant: 'error' });
        } finally {
            setBatchDeleting(false);
        }
    }, [domainList, selectedIds, enqueueSnackbar, fetchDomains]);

    const handleFlushCache = React.useCallback(async () => {
        setFlushing(true);
        try {
            const res = await smartdnsServer.FlushCache();
            if (res.error) {
                enqueueSnackbar(t("Failed to clear cache"), { variant: 'error' });
                return;
            }
            enqueueSnackbar(t("Cache cleared"), { variant: 'success' });
            setSelectedIds(new Set());
            await fetchDomains();
        } catch {
            enqueueSnackbar(t("Failed to clear cache"), { variant: 'error' });
        } finally {
            setFlushing(false);
        }
    }, [enqueueSnackbar, fetchDomains]);

    const closeButton = (
        <Button
            key="close"
            variant="outlined"
            sx={PRIMARY_OUTLINED_SX}
            startIcon={compact ? undefined : <CloseOutlined />}
            onClick={(event) => {
                playClickAnimation(event);
                handleClose();
            }}
            disabled={batchDeleting || flushing}
        >
            {t("Close")}
        </Button>
    );
    const batchDeleteButton = (
        <Button
            key="batch-delete"
            variant="outlined"
            color="error"
            sx={ERROR_OUTLINED_SX}
            startIcon={compact ? undefined : batchDeleting ? <CircularProgress size={16} color="inherit" /> : <DeleteSweepOutlined />}
            onClick={(event) => {
                playClickAnimation(event);
                void handleBatchDelete();
            }}
            disabled={batchDeleting || flushing || selectedIds.size === 0}
        >
            {compact ? t("Delete") : t("Batch delete")}
        </Button>
    );
    const flushButton = (
        <Button
            key="flush"
            variant="outlined"
            sx={PRIMARY_OUTLINED_SX}
            startIcon={compact ? undefined : flushing ? <CircularProgress size={16} color="inherit" /> : <CleaningServicesOutlined />}
            onClick={(event) => {
                playClickAnimation(event);
                void handleFlushCache();
            }}
            disabled={batchDeleting || flushing}
        >
            {compact ? t("Clear") : t("Flush cache")}
        </Button>
    );

    return (
        <Dialog open={open} onClose={handleClose} maxWidth="lg" fullWidth>
            <DialogTitle>{t("Cached Domains")}</DialogTitle>
            <DialogContent>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2, flexWrap: 'wrap' }}>
                    <TextField
                        size="small"
                        placeholder={t("Search...")}
                        value={searchInput}
                        onChange={(e) => setSearchInput(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                                handleSearch();
                            }
                        }}
                        sx={{
                            flex: '1 1 320px',
                            minWidth: 0,
                            maxWidth: { xs: '100%', md: 'none' },
                        }}
                    />
                    <Button
                        variant="outlined"
                        sx={{ ...PRIMARY_OUTLINED_SX, flexShrink: 0 }}
                        startIcon={compact ? undefined : <SearchOutlined />}
                        onClick={(event) => {
                            playClickAnimation(event);
                            handleSearch();
                        }}
                    >
                        {t("Search")}
                    </Button>
                    <Button
                        variant="outlined"
                        sx={{ ...PRIMARY_OUTLINED_SX, flexShrink: 0 }}
                        startIcon={compact ? undefined : <RestartAlt />}
                        onClick={(event) => {
                            playClickAnimation(event);
                            handleResetSearch();
                        }}
                    >
                        {t("Reset")}
                    </Button>
                </Box>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                    <Select
                        value={rowsPerPage}
                        onChange={(e) => setRowsPerPage(Number(e.target.value))}
                        size="small"
                    >
                        <MenuItem value={10}>10</MenuItem>
                        <MenuItem value={20}>20</MenuItem>
                        <MenuItem value={50}>50</MenuItem>
                        <MenuItem value={100}>100</MenuItem>
                    </Select>
                    <Pagination
                        count={totalPages}
                        page={page}
                        onChange={(_, value) => setPage(value)}
                        color="primary"
                    />
                </Box>
                {loading ? (
                    <CircularProgress />
                ) : (
                    <TableContainer component={Paper}>
                        <Table size="small" sx={{ tableLayout: 'fixed', minWidth: compact ? 0 : 700 }}>
                            <TableHead>
                                <TableRow>
                                    {compact ? (
                                        <>
                                            <TableCell padding="none" sx={{ width: '10%', pl: 1, pr: 0 }}>
                                                <Checkbox
                                                    size="small"
                                                    sx={{ p: 0.5 }}
                                                    checked={allPageSelected}
                                                    indeterminate={somePageSelected}
                                                    onChange={handleSelectAll}
                                                    slotProps={{ input: { 'aria-label': t("Select all") } }}
                                                />
                                            </TableCell>
                                            <TableCell sx={{ width: '60%', whiteSpace: 'normal' }}>{t("Domain")}</TableCell>
                                            <TableCell sx={{ width: '30%', whiteSpace: 'nowrap', textAlign: 'right' }}>{t("Type")}</TableCell>
                                        </>
                                    ) : (
                                        <>
                                            <TableCell padding="checkbox" sx={{ width: '4%' }}>
                                                <Checkbox
                                                    size="small"
                                                    checked={allPageSelected}
                                                    indeterminate={somePageSelected}
                                                    onChange={handleSelectAll}
                                                    slotProps={{ input: { 'aria-label': t("Select all") } }}
                                                />
                                            </TableCell>
                                            <TableCell sx={{ width: '8%', whiteSpace: 'nowrap' }}>
                                                <TableSortLabel
                                                    active={orderBy === 'id'}
                                                    direction={orderBy === 'id' ? order : 'asc'}
                                                    onClick={() => handleSort('id')}
                                                >
                                                    {t("ID")}
                                                </TableSortLabel>
                                            </TableCell>
                                            <TableCell sx={{ width: '40%', whiteSpace: 'normal' }}>
                                                <TableSortLabel
                                                    active={orderBy === 'domain'}
                                                    direction={orderBy === 'domain' ? order : 'asc'}
                                                    onClick={() => handleSort('domain')}
                                                >
                                                    {t("Domain")}
                                                </TableSortLabel>
                                            </TableCell>
                                            <TableCell sx={{ width: '10%', whiteSpace: 'nowrap' }}>
                                                <TableSortLabel
                                                    active={orderBy === 'qtype'}
                                                    direction={orderBy === 'qtype' ? order : 'asc'}
                                                    onClick={() => handleSort('qtype')}
                                                >
                                                    {t("Type")}
                                                </TableSortLabel>
                                            </TableCell>
                                            <TableCell sx={{ width: '16%', whiteSpace: 'nowrap' }}>
                                                <TableSortLabel
                                                    active={orderBy === 'cached_time'}
                                                    direction={orderBy === 'cached_time' ? order : 'asc'}
                                                    onClick={() => handleSort('cached_time')}
                                                >
                                                    {t("Time")}
                                                </TableSortLabel>
                                            </TableCell>
                                            <TableCell sx={{ width: '12%', whiteSpace: 'nowrap' }}>
                                                {t("TTL (s)")}
                                            </TableCell>
                                            <TableCell sx={{ width: '10%', whiteSpace: 'nowrap' }}>
                                                {t("Action")}
                                            </TableCell>
                                        </>
                                    )}
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {paginatedDomains.map((item, index) => (
                                    <TableRow key={item.id} selected={selectedIds.has(item.id)}>
                                        {compact ? (
                                            <>
                                                <TableCell padding="none" sx={{ width: '10%', pl: 1, pr: 0 }}>
                                                    <Checkbox
                                                        size="small"
                                                        sx={{ p: 0.5 }}
                                                        checked={selectedIds.has(item.id)}
                                                        onChange={(event) => handleSelectOne(item.id, event.target.checked)}
                                                        slotProps={{ input: { 'aria-label': `${t("Select")} ${item.domain}` } }}
                                                    />
                                                </TableCell>
                                                <HintTooltip title={item.domain} arrow>
                                                    <TableCell
                                                        sx={{
                                                            width: '60%', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                                                            cursor: 'pointer', '&:hover': { color: 'primary.main' },
                                                        }}
                                                        onClick={() => { void handleCopyDomain(item.domain); }}
                                                    >
                                                        {item.domain}
                                                    </TableCell>
                                                </HintTooltip>
                                                <TableCell sx={{ width: '30%', whiteSpace: 'nowrap', textAlign: 'right' }}>
                                                    {getDomainTypeName(item.qtype)}
                                                </TableCell>
                                            </>
                                        ) : (
                                            <>
                                                <TableCell padding="checkbox" sx={{ width: '4%' }}>
                                                    <Checkbox
                                                        size="small"
                                                        checked={selectedIds.has(item.id)}
                                                        onChange={(event) => handleSelectOne(item.id, event.target.checked)}
                                                        slotProps={{ input: { 'aria-label': `${t("Select")} ${item.domain}` } }}
                                                    />
                                                </TableCell>
                                                <TableCell sx={{ width: '8%', whiteSpace: 'nowrap' }}>
                                                    {index + 1 + (page - 1) * rowsPerPage}
                                                </TableCell>
                                                <HintTooltip title={item.domain} arrow>
                                                    <TableCell
                                                        sx={{
                                                            width: '40%', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                                                            cursor: 'pointer', '&:hover': { color: 'primary.main' },
                                                        }}
                                                        onClick={() => { void handleCopyDomain(item.domain); }}
                                                    >
                                                        {item.domain}
                                                    </TableCell>
                                                </HintTooltip>
                                                <TableCell sx={{ width: '10%', whiteSpace: 'nowrap' }}>
                                                    {getDomainTypeName(item.qtype)}
                                                </TableCell>
                                                <TableCell sx={{ width: '16%', whiteSpace: 'nowrap' }}>
                                                    {new Date(item.cached_time * 1000).toLocaleString()}
                                                </TableCell>
                                                <TableCell sx={{ width: '12%', whiteSpace: 'nowrap' }}>{item.ttl_remaining}</TableCell>
                                                <TableCell sx={{ width: '10%', whiteSpace: 'nowrap' }}>
                                                    <HintTooltip title={t("Delete")} arrow>
                                                        <IconButton
                                                            size="small"
                                                            color="error"
                                                            disabled={deletingId === item.id || batchDeleting || flushing}
                                                            onClick={() => handleDelete(item)}
                                                        >
                                                            <DeleteOutlined fontSize="small" />
                                                        </IconButton>
                                                    </HintTooltip>
                                                </TableCell>
                                            </>
                                        )}
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </TableContainer>
                )}
            </DialogContent>
            <DialogActions sx={{ justifyContent: 'center', flexWrap: 'wrap', gap: 1 }}>
                {batchDeleteButton}
                {flushButton}
                {closeButton}
            </DialogActions>
        </Dialog>
    );
});
