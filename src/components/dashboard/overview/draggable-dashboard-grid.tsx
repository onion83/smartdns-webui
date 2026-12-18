"use client";

import * as React from 'react';
import Box from '@mui/material/Box';
import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import { Responsive, useContainerWidth } from 'react-grid-layout';
import type { Layout, LayoutItem, ResponsiveLayouts } from 'react-grid-layout';
import { useTranslation } from 'react-i18next';

import { DailyQueryCountCard } from './daily-query-count';
import { DomainGroupPieCard } from './domain-group-pie';
import { DomainTypeBarCard } from './domain-type-bar';
import { HourlyQueryCountCard } from './hourly-query-count';
import { HourlyQueryLatencyCard } from './hourly-query-latency';
import { HourlyReplyCodeStackedBarCard } from './hourly-reply-code-stacked-bar';
import { MetricsCards } from './metrics-cards';
import { TopClientsCard } from './top-clients';
import { TopDomainsCard } from './top-domain';

import "react-grid-layout/css/styles.css";
import "react-resizable/css/styles.css";

const STORAGE_KEY = "smartdns-dashboard-layout-v1";

const ROW_HEIGHT = 8;
const MARGIN_Y = 16;

/** Convert a measured pixel height into the grid row count RGL needs. */
function heightToRows(pixelHeight: number): number {
  // Item height = ROW_HEIGHT * h + MARGIN_Y * (h - 1)
  return Math.max(2, Math.ceil((pixelHeight + MARGIN_Y) / (ROW_HEIGHT + MARGIN_Y)));
}

const CARD_IDS = [
  "metrics",
  "hourlyQuery",
  "dailyQuery",
  "latency",
  "replyCode",
  "groupPie",
  "domainType",
  "topClients",
  "topDomains",
] as const;

type CardId = (typeof CARD_IDS)[number];

function item(id: CardId, x: number, y: number, w: number, h: number): LayoutItem {
  return { i: id, x, y, w, h, minW: 1, minH: 2 };
}

// rowHeight=8 + marginY=16 -> cell height = 24*h - 16 px
const twoColumnLayout: LayoutItem[] = [
  item("metrics", 0, 0, 12, 13),
  item("hourlyQuery", 0, 13, 6, 14),
  item("dailyQuery", 6, 13, 6, 14),
  item("latency", 0, 27, 6, 18),
  item("replyCode", 6, 27, 6, 18),
  item("groupPie", 0, 45, 6, 16),
  item("domainType", 6, 45, 6, 16),
  item("topClients", 0, 61, 6, 30),
  item("topDomains", 6, 61, 6, 30),
];

// In single-column mode the 6 metric tiles wrap to 3 rows, so the metrics
// card needs a taller cell here than in the two-column layout.
const singleColumnLayout: LayoutItem[] = [
  item("metrics", 0, 0, 6, 20),
  item("hourlyQuery", 0, 20, 6, 14),
  item("dailyQuery", 0, 34, 6, 14),
  item("latency", 0, 48, 6, 18),
  item("replyCode", 0, 66, 6, 18),
  item("groupPie", 0, 84, 6, 16),
  item("domainType", 0, 100, 6, 16),
  item("topClients", 0, 116, 6, 30),
  item("topDomains", 0, 146, 6, 30),
];

const DEFAULT_LAYOUTS: ResponsiveLayouts = {
  lg: twoColumnLayout,
  md: twoColumnLayout,
  sm: twoColumnLayout,
  xs: singleColumnLayout,
};

const BREAKPOINTS = { lg: 1200, md: 996, sm: 768, xs: 0 };
// Keep two columns on desktop/tablet widths; only collapse into a single
// column on genuinely small screens (xs, < 768px container).
const COLS = { lg: 12, md: 12, sm: 12, xs: 6 };

function isLayoutItem(value: unknown): value is LayoutItem {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const candidate = value as Partial<LayoutItem>;
  return (
    typeof candidate.i === "string" &&
    typeof candidate.x === "number" &&
    typeof candidate.y === "number" &&
    typeof candidate.w === "number" &&
    typeof candidate.h === "number"
  );
}

/** Merge a saved layout with defaults so newly added cards still appear. */
function mergeLayouts(saved: unknown): ResponsiveLayouts {
  const base: ResponsiveLayouts = {
    lg: twoColumnLayout.map((entry) => ({ ...entry })),
    md: twoColumnLayout.map((entry) => ({ ...entry })),
    sm: twoColumnLayout.map((entry) => ({ ...entry })),
    xs: singleColumnLayout.map((entry) => ({ ...entry })),
  };
  if (typeof saved !== "object" || saved === null) {
    return base;
  }

  const savedLayouts = saved as Record<string, unknown>;
  for (const breakpoint of Object.keys(base)) {
    const savedItems = savedLayouts[breakpoint];
    if (!Array.isArray(savedItems)) {
      continue;
    }
    const merged: LayoutItem[] = [...(base[breakpoint] ?? [])];
    for (const savedItem of savedItems) {
      if (!isLayoutItem(savedItem) || !CARD_IDS.includes(savedItem.i as CardId)) {
        continue;
      }
      const index = merged.findIndex((entry) => entry.i === savedItem.i);
      if (index !== -1) {
        merged[index] = {
          ...merged[index],
          x: savedItem.x,
          y: savedItem.y,
          w: savedItem.w,
          h: savedItem.h,
        };
      }
    }
    base[breakpoint] = merged;
  }
  return base;
}

function loadLayouts(): ResponsiveLayouts {
  if (typeof window === "undefined") {
    return DEFAULT_LAYOUTS;
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw === null ? DEFAULT_LAYOUTS : mergeLayouts(JSON.parse(raw) as unknown);
  } catch {
    return DEFAULT_LAYOUTS;
  }
}

const CARD_SX = { height: "100%", width: "100%" };

export function DraggableDashboardGrid(): React.JSX.Element {
  const { t } = useTranslation();
  const { width, containerRef, mounted } = useContainerWidth({ measureBeforeMount: true });
  const [layouts, setLayouts] = React.useState<ResponsiveLayouts>(DEFAULT_LAYOUTS);
  const [resetKey, setResetKey] = React.useState(0);
  const loadedRef = React.useRef(false);
  const metricsRef = React.useRef<HTMLDivElement>(null);
  const [metricsRows, setMetricsRows] = React.useState<number | null>(null);

  React.useEffect(() => {
    setLayouts(loadLayouts());
    loadedRef.current = true;
  }, []);

  // The metric tiles wrap into 1/2/3 rows depending on viewport breakpoints,
  // while react-grid-layout uses container breakpoints. Measure the real
  // content height so the metrics cell is never taller than its content (which
  // would leave a wide gap before the charts) nor shorter (which would clip).
  React.useEffect(() => {
    const node = metricsRef.current;
    if (!node || typeof ResizeObserver === "undefined") {
      return;
    }
    const observer = new ResizeObserver(() => {
      const height = node.getBoundingClientRect().height;
      if (height > 0) {
        setMetricsRows((previous: number | null) => {
          const next = heightToRows(height);
          return previous === next ? previous : next;
        });
      }
    });
    observer.observe(node);
    return (): void => observer.disconnect();
  }, [mounted]);

  const effectiveLayouts = React.useMemo<ResponsiveLayouts>(() => {
    if (metricsRows === null) {
      return layouts;
    }
    const result: ResponsiveLayouts = {};
    for (const [breakpoint, items] of Object.entries(layouts)) {
      if (!items) {
        continue;
      }
      result[breakpoint] = items.map((entry: LayoutItem) =>
        entry.i === "metrics" ? { ...entry, h: metricsRows } : entry
      );
    }
    return result;
  }, [layouts, metricsRows]);

  const handleLayoutChange = React.useCallback((_current: Layout, next: ResponsiveLayouts): void => {
    if (!loadedRef.current) {
      return;
    }
    setLayouts(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Storage unavailable (private mode / quota) — layout still applies in-session.
    }
  }, []);

  const handleReset = React.useCallback((): void => {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // NOOP
    }
    setLayouts(DEFAULT_LAYOUTS);
    setResetKey((previous: number) => previous + 1);
  }, []);

  return (
    <Box ref={containerRef} className="dashboard-drag-grid">
      {mounted ? (
        <Responsive
          key={resetKey}
          className="dashboard-drag-layout"
          width={width}
          layouts={effectiveLayouts}
          breakpoints={BREAKPOINTS}
          cols={COLS}
          rowHeight={8}
          margin={[16, 16]}
          containerPadding={[0, 0]}
          resizeConfig={{ enabled: false }}
          dragConfig={{
            enabled: true,
            handle: ".MuiCardHeader-root",
            cancel: "button, input, a, .MuiSwitch-root, .MuiButtonBase-root, [role='switch']",
            allowMobileScroll: true,
          }}
          onLayoutChange={handleLayoutChange}
        >
          <div key="metrics">
            <div ref={metricsRef} style={{ height: "auto" }}>
              <MetricsCards />
            </div>
          </div>
          <div key="hourlyQuery">
            <HourlyQueryCountCard sx={CARD_SX} />
          </div>
          <div key="dailyQuery">
            <DailyQueryCountCard sx={CARD_SX} />
          </div>
          <div key="latency">
            <HourlyQueryLatencyCard sx={CARD_SX} />
          </div>
          <div key="replyCode">
            <HourlyReplyCodeStackedBarCard sx={CARD_SX} />
          </div>
          <div key="groupPie">
            <DomainGroupPieCard sx={CARD_SX} />
          </div>
          <div key="domainType">
            <DomainTypeBarCard sx={CARD_SX} />
          </div>
          <div key="topClients">
            <TopClientsCard sx={CARD_SX} />
          </div>
          <div key="topDomains">
            <TopDomainsCard sx={CARD_SX} />
          </div>
        </Responsive>
      ) : null}
      <Box sx={{ display: "flex", justifyContent: "center", mt: 2 }}>
        <Tooltip title={t("Reset Layout")}>
          <IconButton size="small" aria-label={t("Reset Layout")} onClick={handleReset}>
            <RestartAltIcon fontSize="small" />
          </IconButton>
        </Tooltip>
      </Box>
    </Box>
  );
}
