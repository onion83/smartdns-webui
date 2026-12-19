"use client";

import * as React from 'react';
import { flushSync } from 'react-dom';
import Box from '@mui/material/Box';
import IconButton from '@mui/material/IconButton';
import { HintTooltip } from '@/components/common/hint-tooltip';
import LockIcon from '@mui/icons-material/Lock';
import LockOpenIcon from '@mui/icons-material/LockOpen';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import { Responsive, useContainerWidth, verticalCompactor } from 'react-grid-layout';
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

const STORAGE_KEY = "smartdns-dashboard-layout-v2";
const LOCK_STORAGE_KEY = "smartdns-dashboard-layout-locked-v1";

// Use one pixel per row so horizontal-only margins stay at 16px while each
// item's height can match its content exactly. The 16px gap below every card
// is reserved inside its own row count (RGL's vertical margin is zero).
const GAP = 16;

/** Convert a measured content height into the pixel row count RGL needs. */
function heightToRows(pixelHeight: number): number {
  return Math.max(2, Math.ceil(pixelHeight) + GAP);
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

function item(id: CardId, x: number, y: number, w: number, h: number, pinned = false): LayoutItem {
  return { i: id, x, y, w, h, minW: 1, minH: 40, ...(pinned ? { static: true } : {}) };
}

// rowHeight=1 + marginY=0 -> cell height = h px, including a 16px gap below
// the card. Measurements replace these defaults once the cards have rendered.
const twoColumnLayout: LayoutItem[] = [
  item("metrics", 0, 0, 12, 440, true),
  item("hourlyQuery", 0, 440, 6, 312),
  item("dailyQuery", 6, 440, 6, 312),
  item("latency", 0, 736, 6, 416),
  item("replyCode", 6, 736, 6, 416),
  item("groupPie", 0, 1152, 6, 368),
  item("domainType", 6, 1152, 6, 368),
  item("topClients", 0, 1520, 6, 704),
  item("topDomains", 6, 1520, 6, 704),
];

// In single-column mode the 6 metric tiles wrap to 3 rows, so the metrics
// card needs a taller cell here than in the two-column layout.
const singleColumnLayout: LayoutItem[] = [
  item("metrics", 0, 0, 6, 440, true),
  item("hourlyQuery", 0, 440, 6, 312),
  item("dailyQuery", 0, 736, 6, 312),
  item("latency", 0, 1032, 6, 416),
  item("replyCode", 0, 1448, 6, 416),
  item("groupPie", 0, 1864, 6, 368),
  item("domainType", 0, 2232, 6, 368),
  item("topClients", 0, 2600, 6, 704),
  item("topDomains", 0, 3304, 6, 704),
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

function breakpointForWidth(width: number): keyof typeof BREAKPOINTS {
  if (width >= BREAKPOINTS.lg) {
    return "lg";
  }
  if (width >= BREAKPOINTS.md) {
    return "md";
  }
  if (width >= BREAKPOINTS.sm) {
    return "sm";
  }
  return "xs";
}

const DRAG_MEASURING_CLASS = "dashboard-drag-measuring";
const DRAG_COLLAPSED_HEIGHT_VAR = "--drag-collapsed-height";
const LONG_PRESS_MS = 500;
const LONG_PRESS_MOVE_TOLERANCE = 8;
const LONG_PRESS_CLASS = "dashboard-drag-long-pressing";

function getDraggedCardId(header: HTMLElement): string | undefined {
  const id = header.closest<HTMLElement>(".react-grid-item[data-card-id]")?.dataset.cardId;
  return id && id !== "metrics" ? id : undefined;
}

function isDragHandleTarget(target: HTMLElement): HTMLElement | null {
  const header = target.closest<HTMLElement>(".MuiCardHeader-root");
  if (!header || target.closest("button, input, a, .MuiSwitch-root, .MuiButtonBase-root, [role='switch']")) {
    return null;
  }
  return getDraggedCardId(header) ? header : null;
}

interface DragStartPointer {
  pointerType: string;
  pointerId: number;
  clientX: number;
  clientY: number;
  pageX: number;
  pageY: number;
  screenX: number;
  screenY: number;
  touch?: Touch;
}

/** Replay the held pointer as the drag start event react-draggable expects. */
function dispatchDragStart(target: HTMLElement, pointer: DragStartPointer): void {
  if (pointer.pointerType === "touch") {
    // Reusing the original Touch keeps its identifier, so the real touchmove
    // stream that follows is still accepted by react-draggable.
    const touch = pointer.touch ?? new Touch({
      identifier: pointer.pointerId,
      target,
      clientX: pointer.clientX,
      clientY: pointer.clientY,
      pageX: pointer.pageX,
      pageY: pointer.pageY,
      screenX: pointer.screenX,
      screenY: pointer.screenY,
    });
    target.dispatchEvent(new TouchEvent("touchstart", {
      bubbles: true,
      cancelable: true,
      touches: [touch],
      targetTouches: [touch],
      changedTouches: [touch],
    }));
    return;
  }
  target.dispatchEvent(new MouseEvent("mousedown", {
    bubbles: true,
    cancelable: true,
    button: 0,
    buttons: 1,
    view: window,
    clientX: pointer.clientX,
    clientY: pointer.clientY,
  }));
}

function getDragItems(layout: HTMLElement): HTMLElement[] {
  return [...layout.querySelectorAll<HTMLElement>('.react-grid-item[data-drag-card="chart"]')];
}

/**
 * Measure how much vertical space each panel needs when only its card header
 * is kept. The metrics group is removed from the compact layout, so it is
 * never part of this measurement.
 */
function measureCompactDragHeights(container: HTMLElement | null): Map<string, number> {
  const rows = new Map<string, number>();
  const layout = container?.querySelector<HTMLElement>(".dashboard-drag-layout");
  if (!layout) {
    return rows;
  }

  layout.classList.add(DRAG_MEASURING_CLASS);
  try {
    for (const item of getDragItems(layout)) {
      const card = item.querySelector<HTMLElement>(".MuiCard-root");
      if (!card) {
        continue;
      }
      const header = card.querySelector<HTMLElement>(":scope > .MuiCardHeader-root");
      // The card may be stretched to the grid cell height, so measure from the
      // card top to the header bottom instead of the card itself.
      const height = header
        ? Math.ceil(header.getBoundingClientRect().bottom - card.getBoundingClientRect().top)
        : Math.ceil(card.getBoundingClientRect().height);
      if (height > 0) {
        item.style.setProperty(DRAG_COLLAPSED_HEIGHT_VAR, `${height}px`);
        const id = item.dataset.cardId;
        if (id) {
          rows.set(id, Math.max(2, Math.ceil(height) + GAP));
        }
      }
    }
  } finally {
    layout.classList.remove(DRAG_MEASURING_CLASS);
  }
  return rows;
}

function clearCompactDragHeights(container: HTMLElement | null): void {
  const layout = container?.querySelector<HTMLElement>(".dashboard-drag-layout");
  if (!layout) {
    return;
  }
  for (const item of getDragItems(layout)) {
    item.style.removeProperty(DRAG_COLLAPSED_HEIGHT_VAR);
  }
}

/**
 * Measure the natural content height of a panel. The grid forces every item's
 * direct child to height:100%, so a single Card mirrors the cell height and we
 * sum its children instead. The metrics grid keeps its natural height, so we
 * span all its tiles to get the height the wrap actually needs.
 */
function measurePanelContentHeight(item: HTMLElement, id: string): number | null {
  if (id === "metrics") {
    const rects = [...item.querySelectorAll<HTMLElement>(".MuiCard-root")].map((card) => card.getBoundingClientRect());
    if (rects.length === 0) {
      return null;
    }
    const top = Math.min(...rects.map((rect) => rect.top));
    const bottom = Math.max(...rects.map((rect) => rect.bottom));
    return bottom > top ? Math.ceil(bottom - top) : null;
  }
  const card = item.querySelector<HTMLElement>(".MuiCard-root");
  if (!card) {
    return null;
  }
  let total = 0;
  for (const child of card.children) {
    total += child.getBoundingClientRect().height;
  }
  return total > 0 ? Math.ceil(total) : null;
}

function cloneLayouts(source: ResponsiveLayouts): ResponsiveLayouts {
  const result: ResponsiveLayouts = {};
  for (const [breakpoint, items] of Object.entries(source)) {
    result[breakpoint] = items?.map((entry) => ({ ...entry }));
  }
  return result;
}

/** Keep the metrics group pinned at the top and non-draggable in every layout. */
function pinMetrics(items?: readonly LayoutItem[]): LayoutItem[] | undefined {
  return items?.map((entry) =>
    entry.i === "metrics" ? { ...entry, x: 0, y: 0, static: true } : entry
  );
}

/**
 * Collapse the dashboard to header-sized rows during an xs drag. The metric
 * group is removed entirely. All remaining panels form one tight list in their
 * existing order, then the list is shifted so the held panel starts at its
 * original row under the finger instead of leaving a gap above it.
 */
function buildCompactDragLayouts(
  source: ResponsiveLayouts,
  rows: Map<string, number>,
  draggedId?: string
): ResponsiveLayouts {
  const result = cloneLayouts(source);
  const items = (result.xs ?? []).filter((entry) => entry.i !== "metrics");
  if (items.length === 0) {
    return result;
  }
  const compactHeight = (entry: LayoutItem): number => rows.get(entry.i) ?? 72;
  const ordered = [...items].sort((a, b) => a.y - b.y || a.x - b.x);

  const compactRows = new Map<string, number>();
  let cursor = 0;
  for (const entry of ordered) {
    compactRows.set(entry.i, cursor);
    cursor += compactHeight(entry);
  }
  const dragged = draggedId ? items.find((entry) => entry.i === draggedId) : undefined;
  const shift = dragged ? Math.max(0, dragged.y - (compactRows.get(dragged.i) ?? 0)) : 0;

  result.xs = ordered.map((entry) => ({
    ...entry,
    x: 0,
    y: (compactRows.get(entry.i) ?? 0) + shift,
    w: COLS.xs,
    h: compactHeight(entry),
  }));
  return result;
}

/**
 * Keep the other panels in their original slots and insert the held panel
 * wherever it currently sits. RGL still renders the held panel under the
 * finger; this layout only decides the final order for onDragStop.
 */
function buildDragOrderLayout(
  layout: Layout,
  rows: Map<string, number>,
  order: readonly string[],
  startRow: number,
  draggedId: string
): Layout {
  const byId = new Map(layout.map((entry) => [entry.i, entry]));
  const dragged = byId.get(draggedId);
  if (!dragged) {
    return layout;
  }
  const panelHeight = (entry: LayoutItem): number => rows.get(entry.i) ?? 72;
  const others = order
    .filter((id) => id !== "metrics" && id !== draggedId)
    .map((id) => byId.get(id))
    .filter((entry): entry is LayoutItem => entry !== undefined);

  let insertIndex = others.length;
  let cursor = startRow;
  for (const [index, entry] of others.entries()) {
    const height = panelHeight(entry);
    if (dragged.y < cursor + height / 2) {
      insertIndex = index;
      break;
    }
    cursor += height;
  }

  const arranged: LayoutItem[] = [];
  const place = (entry: LayoutItem): void => {
    arranged.push({ ...entry, x: 0, y: cursor, w: COLS.xs, h: panelHeight(entry) });
    cursor += panelHeight(entry);
  };
  cursor = startRow;
  for (let index = 0; index < insertIndex; index += 1) {
    place(others[index]);
  }
  place(dragged);
  for (let index = insertIndex; index < others.length; index += 1) {
    place(others[index]);
  }
  return arranged;
}

/** Reapply original heights after a compact drag while keeping the new order. */
function restoreHeightsAfterDrag(original: ResponsiveLayouts, dropped: ResponsiveLayouts): ResponsiveLayouts {
  const result = cloneLayouts(original);
  const droppedXs = dropped.xs;
  if (!droppedXs || !result.xs) {
    return result;
  }
  const order = [...droppedXs].sort((a, b) => a.y - b.y || a.x - b.x).map((entry) => entry.i);
  const pinnedOrder = ["metrics", ...order.filter((id) => id !== "metrics")];
  const originalItems = pinMetrics(result.xs) ?? [];
  const byId = new Map(originalItems.map((entry) => [entry.i, entry]));
  const restored: LayoutItem[] = [];
  let y = 0;
  for (const id of pinnedOrder) {
    const entry = byId.get(id);
    if (!entry) {
      continue;
    }
    restored.push({
      ...entry,
      x: 0,
      y,
      w: COLS.xs,
      ...(entry.i === "metrics" ? { static: true } : {}),
    });
    y += entry.h;
  }
  result.xs = restored;
  return result;
}

function isLayoutItem(value: unknown): value is LayoutItem {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const candidate = value as Partial<LayoutItem>;
  return (
    typeof candidate.i === "string" &&
    typeof candidate.x === "number" && Number.isFinite(candidate.x) &&
    typeof candidate.y === "number" && Number.isFinite(candidate.y) &&
    typeof candidate.w === "number" && Number.isFinite(candidate.w) &&
    typeof candidate.h === "number" && Number.isFinite(candidate.h)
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
        // Clamp to sane ranges: a corrupted or hand-edited saved layout
        // must not be able to park a card off-grid until manual reset.
        merged[index] = {
          ...merged[index],
          x: Math.min(Math.max(Math.round(savedItem.x), 0), 11),
          y: Math.min(Math.max(savedItem.y, 0), 100000),
          w: Math.min(Math.max(Math.round(savedItem.w), 1), 12),
          h: Math.min(Math.max(savedItem.h, 1), 10000),
        };
      }
    }
    base[breakpoint] = pinMetrics(merged) ?? [];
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

function loadLocked(): boolean {
  if (typeof window === "undefined") {
    return false;
  }
  try {
    return window.localStorage.getItem(LOCK_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export function DraggableDashboardGrid(): React.JSX.Element {
  const { t } = useTranslation();
  const { width, containerRef, mounted } = useContainerWidth({ measureBeforeMount: true });
  const [layouts, setLayouts] = React.useState<ResponsiveLayouts>(DEFAULT_LAYOUTS);
  const [locked, setLocked] = React.useState<boolean>(false);
  const [lockLoaded, setLockLoaded] = React.useState<boolean>(false);
  const [resetKey, setResetKey] = React.useState(0);
  const loadedRef = React.useRef(false);
  const [cardRows, setCardRows] = React.useState<Record<string, number>>({});
  const [dragging, setDragging] = React.useState<boolean>(false);
  const [dragArmed, setDragArmed] = React.useState<boolean>(false);
  const [compactDragLayouts, setCompactDragLayouts] = React.useState<ResponsiveLayouts | null>(null);
  const [dragMinHeight, setDragMinHeight] = React.useState<number | null>(null);
  const [resizing, setResizing] = React.useState<boolean>(false);
  const draggingRef = React.useRef(false);
  const resizeEndTimerRef = React.useRef<number | null>(null);
  const restoringRef = React.useRef(false);
  const longPressTimerRef = React.useRef<number | null>(null);
  const preDragLayoutsRef = React.useRef<ResponsiveLayouts | null>(null);
  const dropLayoutsRef = React.useRef<ResponsiveLayouts | null>(null);
  const activeDragIdRef = React.useRef<string | undefined>(undefined);
  const dragMovingRef = React.useRef(false);
  const compactDragRef = React.useRef<{
    rows: Map<string, number>;
    order: string[];
    startRow: number;
  } | null>(null);
  const compactLayout = width < BREAKPOINTS.sm;

  // RGL animates item height for 200ms. While the browser window is being
  // resized, metrics cards can change row count, so that animation makes the
  // whole panel look like it is wobbling. Disable transitions until resizing
  // has settled, then let the final layout apply immediately.
  React.useEffect(() => {
    const handleResize = (): void => {
      setResizing(true);
      if (resizeEndTimerRef.current !== null) {
        window.clearTimeout(resizeEndTimerRef.current);
      }
      resizeEndTimerRef.current = window.setTimeout(() => {
        setResizing(false);
        resizeEndTimerRef.current = null;
      }, 150);
    };
    window.addEventListener("resize", handleResize);
    return (): void => {
      window.removeEventListener("resize", handleResize);
      if (resizeEndTimerRef.current !== null) {
        window.clearTimeout(resizeEndTimerRef.current);
      }
    };
  }, []);

  // RGL compacts layouts both when the prop is injected and on every drag
  // step. Keep the injected layout as built, and during a drag treat the held
  // panel as a fixed obstacle so the other panels can rearrange around it.
  const draggedAwareCompactor = React.useMemo(() => ({
    type: "vertical" as const,
    allowOverlap: false,
    compact(layout: Layout, cols: number): Layout {
      if (!dragMovingRef.current) {
        return layout;
      }
      const draggedId = activeDragIdRef.current;
      const context = compactDragRef.current;
      if (!draggedId || !context) {
        return verticalCompactor.compact(layout, cols);
      }
      return buildDragOrderLayout(layout, context.rows, context.order, context.startRow, draggedId);
    },
  }), []);

  React.useEffect(() => {
    setLayouts(loadLayouts());
    loadedRef.current = true;
  }, []);

  React.useEffect(() => {
    setLocked(loadLocked());
    setLockLoaded(true);
  }, []);

  React.useEffect(() => {
    if (!lockLoaded) {
      return;
    }
    try {
      window.localStorage.setItem(LOCK_STORAGE_KEY, locked ? "1" : "0");
    } catch {
      // Storage unavailable — keep the lock state for this session only.
    }
  }, [locked, lockLoaded]);

  const cancelLongPress = React.useCallback((): void => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    for (const node of containerRef.current?.querySelectorAll(`.${LONG_PRESS_CLASS}`) ?? []) {
      node.classList.remove(LONG_PRESS_CLASS);
    }
  }, [containerRef]);

  React.useEffect(() => (): void => cancelLongPress(), [cancelLongPress]);

  // Once the long press has armed dragging, suppress native scrolling events
  // instead of hiding overflow, so the page keeps its scroll position.
  React.useEffect(() => {
    if (!dragArmed || !compactLayout) {
      return;
    }
    const preventScroll = (event: Event): void => {
      event.preventDefault();
    };
    document.addEventListener("wheel", preventScroll, { passive: false });
    document.addEventListener("touchmove", preventScroll, { passive: false });
    return (): void => {
      document.removeEventListener("wheel", preventScroll);
      document.removeEventListener("touchmove", preventScroll);
    };
  }, [dragArmed, compactLayout]);

  React.useEffect(() => {
    if (!dragging) {
      return;
    }
    const container = containerRef.current;
    return (): void => {
      clearCompactDragHeights(container);
    };
  }, [dragging, containerRef]);

  // Measure each panel's natural content height. Grid children are forced to
  // height:100%, so measuring a Card would just mirror its own cell and grow
  // forever. Watch the inner children instead and rebind when they are replaced
  // (loading spinner -> chart/table).
  React.useEffect(() => {
    if (!mounted || dragging) {
      return;
    }
    const layout = containerRef.current?.querySelector<HTMLElement>(".dashboard-drag-layout");
    if (!layout || typeof ResizeObserver === "undefined") {
      return;
    }
    const measureAll = (): void => {
      if (draggingRef.current) {
        return;
      }
      const next: Record<string, number> = {};
      for (const item of layout.querySelectorAll<HTMLElement>(".react-grid-item[data-card-id]")) {
        const id = item.dataset.cardId;
        if (!id) {
          continue;
        }
        const height = measurePanelContentHeight(item, id);
        if (height !== null) {
          next[id] = heightToRows(height);
        }
      }
      setCardRows((previous: Record<string, number>) => {
        const ids = new Set([...Object.keys(previous), ...Object.keys(next)]);
        for (const id of ids) {
          if (previous[id] !== next[id]) {
            return next;
          }
        }
        return previous;
      });
    };
    let observer: ResizeObserver | null = null;
    const bind = (): void => {
      observer?.disconnect();
      observer = new ResizeObserver(measureAll);
      for (const item of layout.querySelectorAll<HTMLElement>(".react-grid-item[data-card-id]")) {
        const card = item.querySelector<HTMLElement>(".MuiCard-root");
        if (!card) {
          continue;
        }
        for (const child of card.children) {
          observer.observe(child);
        }
      }
    };
    // Chart refreshes mutate the subtree constantly; debounce the rebind
    // so observer churn does not scale with DOM activity.
    let bindTimer: number | undefined;
    const mutations = new MutationObserver(() => {
      window.clearTimeout(bindTimer);
      bindTimer = window.setTimeout(bind, 100);
    });
    mutations.observe(layout, { childList: true, subtree: true });
    bind();
    measureAll();
    return (): void => {
      window.clearTimeout(bindTimer);
      observer?.disconnect();
      mutations.disconnect();
    };
  }, [mounted, dragging, compactDragLayouts, resetKey, containerRef]);

  const effectiveLayouts = React.useMemo<ResponsiveLayouts>(() => {
    const result: ResponsiveLayouts = {};
    for (const [breakpoint, items] of Object.entries(layouts)) {
      if (!items) {
        continue;
      }
      result[breakpoint] = items.map((entry: LayoutItem) => {
        const rows = cardRows[entry.i];
        return rows === undefined ? entry : { ...entry, h: rows };
      });
    }
    return result;
  }, [layouts, cardRows]);

  const handleLayoutChange = React.useCallback((_current: Layout, next: ResponsiveLayouts): void => {
    if (!loadedRef.current || restoringRef.current) {
      return;
    }
    if (draggingRef.current) {
      dropLayoutsRef.current = next;
      return;
    }
    setLayouts(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Storage unavailable (private mode / quota) — layout still applies in-session.
    }
  }, []);

  const handleToggleLock = React.useCallback((): void => {
    setLocked((previous: boolean) => !previous);
  }, []);

  const finishDrag = React.useCallback((finalLayout?: Layout): void => {
    const original = preDragLayoutsRef.current;
    const dropped = finalLayout && original ? { ...original, xs: finalLayout } : dropLayoutsRef.current;
    const committed = dropped ?? (finalLayout ? { ...layouts, [breakpointForWidth(width)]: finalLayout } : null);

    draggingRef.current = false;
    dragMovingRef.current = false;
    restoringRef.current = true;
    setDragging(false);
    setDragArmed(false);
    setCompactDragLayouts(null);
    setDragMinHeight(null);

    if (committed) {
      if (compactLayout && original && dropped) {
        const draggedId = activeDragIdRef.current;
        const originalDragged = draggedId
          ? original.xs?.find((entry) => entry.i === draggedId)
          : undefined;
        const finalDragged = draggedId
          ? dropped.xs?.find((entry) => entry.i === draggedId)
          : undefined;
        const draggedMoved = originalDragged && finalDragged
          ? Math.abs(finalDragged.y - originalDragged.y) >= GAP
          : true;
        // A long press without an actual move is only a scroll gesture on touch
        // screens; keep the original order instead of committing the temporary
        // compact arrangement.
        const restored = draggedMoved ? restoreHeightsAfterDrag(original, dropped) : original;
        setLayouts(restored);
        try {
          window.localStorage.setItem(STORAGE_KEY, JSON.stringify(restored));
        } catch {
          // Storage unavailable — keep the restored order for this session only.
        }
        if (draggedMoved && draggedId) {
          const finalItem = restored.xs?.find((entry) => entry.i === draggedId);
          window.setTimeout((): void => {
            const grid = containerRef.current?.querySelector<HTMLElement>(".dashboard-drag-layout");
            if (!grid || !finalItem) {
              return;
            }
            const nav = document.querySelector<HTMLElement>("header");
            const navBottom = nav?.getBoundingClientRect().bottom ?? 0;
            const gridTop = grid.getBoundingClientRect().top + window.scrollY;
            const itemTop = gridTop + finalItem.y;
            const target = Math.max(0, itemTop - Math.max(navBottom, 24) - 16);
            window.scrollTo({ top: target, behavior: "smooth" });
          }, 80);
        }
      } else {
        setLayouts(committed);
        try {
          window.localStorage.setItem(STORAGE_KEY, JSON.stringify(committed));
        } catch {
          // Storage unavailable — keep the moved layout for this session only.
        }
      }
    }
    preDragLayoutsRef.current = null;
    dropLayoutsRef.current = null;
    compactDragRef.current = null;
    activeDragIdRef.current = undefined;
    window.setTimeout(() => {
      restoringRef.current = false;
    }, 150);
  }, [compactLayout, containerRef, layouts, width]);

  const startCompactDrag = React.useCallback((draggedId?: string): void => {
    if (!compactLayout || draggingRef.current) {
      return;
    }
    const rows = measureCompactDragHeights(containerRef.current);
    // Keep the page height stable so scrollY is not clamped while the grid is
    // collapsed.
    setDragMinHeight(containerRef.current?.getBoundingClientRect().height ?? null);
    const compactLayouts = buildCompactDragLayouts(effectiveLayouts, rows, draggedId);
    preDragLayoutsRef.current = cloneLayouts(effectiveLayouts);
    compactDragRef.current = {
      rows,
      order: [...(effectiveLayouts.xs ?? [])]
        .sort((a, b) => a.y - b.y || a.x - b.x)
        .map((entry) => entry.i),
      startRow: compactLayouts.xs?.reduce((min, entry) => Math.min(min, entry.y), Infinity) ?? 0,
    };
    dropLayoutsRef.current = null;
    activeDragIdRef.current = draggedId;
    draggingRef.current = true;
    setCompactDragLayouts(compactLayouts);
    setDragging(true);
  }, [compactLayout, containerRef, effectiveLayouts]);

  // Short presses on narrow screens only scroll. A 500ms hold with a small
  // movement tolerance arms the drag, matching platform long-press conventions.
  const startLongPress = React.useCallback((header: HTMLElement, pointer: DragStartPointer): void => {
    if (!compactLayout || locked || draggingRef.current || dragArmed || longPressTimerRef.current !== null) {
      return;
    }
    const draggedId = getDraggedCardId(header);
    if (!draggedId) {
      return;
    }
    const startX = pointer.clientX;
    const startY = pointer.clientY;

    function removeListeners(): void {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleEnd);
      window.removeEventListener("pointercancel", handleEnd);
    }
    function handleMove(moveEvent: PointerEvent): void {
      if (Math.hypot(moveEvent.clientX - startX, moveEvent.clientY - startY) > LONG_PRESS_MOVE_TOLERANCE) {
        cancelLongPress();
        removeListeners();
      }
    }
    function handleEnd(): void {
      cancelLongPress();
      removeListeners();
    }

    cancelLongPress();
    header.classList.add(LONG_PRESS_CLASS);
    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleEnd);
    window.addEventListener("pointercancel", handleEnd);
    longPressTimerRef.current = window.setTimeout((): void => {
      longPressTimerRef.current = null;
      removeListeners();
      header.classList.remove(LONG_PRESS_CLASS);
      // RGL captures its layout at drag start, so arm the grid and switch to
      // the compact header-list layout synchronously before replaying the press.
      flushSync(() => {
        setDragArmed(true);
        startCompactDrag(draggedId);
      });
      dispatchDragStart(header, pointer);

      // Fallback for cases where RGL does not emit onDragStop for the replayed
      // start event: always leave the compact state when the pointer is released.
      function handleArmedEnd(): void {
        window.removeEventListener("pointerup", handleArmedEnd);
        window.removeEventListener("mouseup", handleArmedEnd);
        window.removeEventListener("touchend", handleArmedEnd);
        window.removeEventListener("touchcancel", handleArmedEnd);
        window.setTimeout(() => {
          if (draggingRef.current) {
            if (pointer.touch) {
              document.dispatchEvent(new TouchEvent("touchend", {
                bubbles: true,
                cancelable: true,
                touches: [],
                targetTouches: [],
                changedTouches: [pointer.touch],
              }));
            } else {
              document.dispatchEvent(new MouseEvent("mouseup", {
                bubbles: true,
                cancelable: true,
                button: 0,
                buttons: 0,
                view: window,
                clientX: pointer.clientX,
                clientY: pointer.clientY,
              }));
            }
            finishDrag();
          }
        }, 50);
      }
      window.addEventListener("pointerup", handleArmedEnd);
      window.addEventListener("mouseup", handleArmedEnd);
      window.addEventListener("touchend", handleArmedEnd);
      window.addEventListener("touchcancel", handleArmedEnd);
    }, LONG_PRESS_MS);
  }, [compactLayout, locked, dragArmed, cancelLongPress, finishDrag, startCompactDrag]);

  const handlePointerDownCapture = React.useCallback((event: React.PointerEvent<HTMLDivElement>): void => {
    // Touch starts are handled by onTouchStartCapture so the real Touch
    // identifier can be reused when the drag is armed.
    if (event.pointerType === "touch") {
      return;
    }
    const header = isDragHandleTarget(event.target as HTMLElement);
    if (!header) {
      return;
    }
    startLongPress(header, {
      pointerType: "mouse",
      pointerId: event.pointerId,
      clientX: event.clientX,
      clientY: event.clientY,
      pageX: event.pageX,
      pageY: event.pageY,
      screenX: event.screenX,
      screenY: event.screenY,
    });
  }, [startLongPress]);

  const handleTouchStartCapture = React.useCallback((event: React.TouchEvent<HTMLDivElement>): void => {
    const header = isDragHandleTarget(event.target as HTMLElement);
    if (!header) {
      return;
    }
    const touch = event.touches[0];
    if (!touch) {
      return;
    }
    startLongPress(header, {
      pointerType: "touch",
      pointerId: touch.identifier,
      clientX: touch.clientX,
      clientY: touch.clientY,
      pageX: touch.pageX,
      pageY: touch.pageY,
      screenX: touch.screenX,
      screenY: touch.screenY,
      touch: touch as Touch,
    });
  }, [startLongPress]);

  const handleDragStart = React.useCallback((): void => {
    dragMovingRef.current = true;
    startCompactDrag(activeDragIdRef.current);
  }, [startCompactDrag]);

  const handleDragStop = React.useCallback((finalLayout: Layout): void => {
    finishDrag(finalLayout);
  }, [finishDrag]);

  const handleReset = React.useCallback((): void => {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // NOOP
    }
    setCardRows({});
    setLayouts(DEFAULT_LAYOUTS);
    setResetKey((previous: number) => previous + 1);
  }, []);

  const layoutClassName = [
    "dashboard-drag-layout",
    locked ? "dashboard-drag-locked" : "",
    compactLayout ? "dashboard-drag-compact" : "",
    dragArmed && compactLayout ? "dashboard-drag-armed" : "",
    dragging && compactLayout ? "dashboard-drag-compact-dragging" : "",
    resizing ? "dashboard-drag-resizing" : "",
  ].filter(Boolean).join(" ");

  return (
    <Box
      ref={containerRef}
      className="dashboard-drag-grid"
      style={dragMinHeight === null ? undefined : { minHeight: dragMinHeight }}
      onPointerDownCapture={handlePointerDownCapture}
      onTouchStartCapture={handleTouchStartCapture}
    >
      {mounted ? (
        <Responsive
          key={resetKey}
          className={layoutClassName}
          width={width}
          layouts={compactDragLayouts ?? effectiveLayouts}
          breakpoints={BREAKPOINTS}
          cols={COLS}
          compactor={compactLayout && dragging ? draggedAwareCompactor : verticalCompactor}
          rowHeight={1}
          margin={[16, 0]}
          containerPadding={[0, 0]}
          resizeConfig={{ enabled: false }}
          dragConfig={{
            enabled: !locked && (!compactLayout || dragArmed),
            handle: ".MuiCardHeader-root",
            cancel: "button, input, a, .MuiSwitch-root, .MuiButtonBase-root, [role='switch']",
            allowMobileScroll: !compactLayout || !dragArmed,
          }}
          onLayoutChange={handleLayoutChange}
          onDragStart={handleDragStart}
          onDragStop={handleDragStop}
        >
          {compactDragLayouts === null ? (
            <div key="metrics" data-drag-card="chart" data-card-id="metrics">
              <MetricsCards />
            </div>
          ) : null}
          <div key="hourlyQuery" data-drag-card="chart" data-card-id="hourlyQuery">
            <HourlyQueryCountCard />
          </div>
          <div key="dailyQuery" data-drag-card="chart" data-card-id="dailyQuery">
            <DailyQueryCountCard />
          </div>
          <div key="latency" data-drag-card="chart" data-card-id="latency">
            <HourlyQueryLatencyCard />
          </div>
          <div key="replyCode" data-drag-card="chart" data-card-id="replyCode">
            <HourlyReplyCodeStackedBarCard />
          </div>
          <div key="groupPie" data-drag-card="chart" data-card-id="groupPie">
            <DomainGroupPieCard />
          </div>
          <div key="domainType" data-drag-card="chart" data-card-id="domainType">
            <DomainTypeBarCard />
          </div>
          <div key="topClients" data-drag-card="chart" data-card-id="topClients">
            <TopClientsCard />
          </div>
          <div key="topDomains" data-drag-card="chart" data-card-id="topDomains">
            <TopDomainsCard />
          </div>
        </Responsive>
      ) : null}
      <Box sx={{ display: "flex", justifyContent: "center", gap: 1, mt: 2 }}>
        <HintTooltip title={t(locked ? "Unlock Layout" : "Lock Layout")}>
          <IconButton
            size="small"
            color={locked ? "primary" : "default"}
            aria-label={t(locked ? "Unlock Layout" : "Lock Layout")}
            onClick={handleToggleLock}
          >
            {locked ? <LockIcon fontSize="small" /> : <LockOpenIcon fontSize="small" />}
          </IconButton>
        </HintTooltip>
        <HintTooltip title={t("Reset Layout")}>
          <IconButton size="small" aria-label={t("Reset Layout")} onClick={handleReset}>
            <RestartAltIcon fontSize="small" />
          </IconButton>
        </HintTooltip>
      </Box>
    </Box>
  );
}
