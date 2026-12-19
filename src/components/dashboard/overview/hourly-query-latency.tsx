"use client";

import * as React from 'react';
import Box from '@mui/material/Box';
import FormControlLabel from '@mui/material/FormControlLabel';
import Switch from '@mui/material/Switch';
import { useColorScheme } from '@mui/material/styles';
import { Chart, registerables } from 'chart.js';
import { Bubble } from 'react-chartjs-2';
import { useContainerWidth } from 'react-grid-layout';
import { useTranslation } from 'react-i18next';

import { useUser } from '@/hooks/use-user';
import { chartGridColor, chartTextColor, colorForName } from '@/lib/chart-colors';
import { smartdnsServer } from '@/lib/backend/server';
import type { HourlyQueryLatencyResponse } from '@/lib/backend/server';

import { CardLoading } from './card-loading';

Chart.register(...registerables);

function hourLabel(hour: string): string {
  // Backend hour format: "YYYY-MM-DD HH:00:00" (local time).
  return hour.slice(11, 16);
}

const MIN_BUBBLE_RADIUS = 4;
const MAX_BUBBLE_RADIUS = 22;
const Y_BOTTOM_PADDING_RATIO = 0.15;

interface PlotArea {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

interface LatencyPoint {
  x: string;
  y: number;
  queryCount: number | null;
}

function sumCounts(counts: (number | null)[]): number {
  return counts.reduce((total: number, value) => total + (value ?? 0), 0);
}

function maxQueryCount(data: HourlyQueryLatencyResponse): number {
  let maxCount = 0;
  for (const series of data.series) {
    for (const count of series.query_count) {
      if (count !== null && count > maxCount) {
        maxCount = count;
      }
    }
  }
  return maxCount;
}

/**
 * Use the chart's real plot area, not the outer card width: on small screens
 * the Y axis and the legend take a much larger share than the rough 80px
 * estimate did. Keep the largest bubble below half an hour slot and below a
 * small fraction of the plot height so it cannot touch either axis.
 */
function radiusRangeForArea(area: PlotArea, hourCount: number): { min: number; max: number } {
  const plotWidth = Math.max(1, area.right - area.left);
  const plotHeight = Math.max(1, area.bottom - area.top);
  const slotWidth = plotWidth / Math.max(hourCount, 1);
  const max = Math.max(3, Math.min(MAX_BUBBLE_RADIUS, slotWidth * 0.38, plotHeight * 0.08));
  return { min: Math.min(MIN_BUBBLE_RADIUS, max / 3), max };
}

/**
 * Square-root scaling keeps bubble area roughly proportional to query count.
 * Counts are normalized against the maximum across all series/hours.
 */
function radiusForCount(
  count: number | null | undefined,
  minRadius: number,
  maxRadius: number,
  maxCount: number,
): number {
  if (maxCount <= 0 || !count || count <= 0) {
    return minRadius;
  }
  const ratio = Math.sqrt(count) / Math.sqrt(maxCount);
  return minRadius + ratio * (maxRadius - minRadius);
}

interface HourlyQueryLatencyChartProps {
  data: HourlyQueryLatencyResponse;
  showAll: boolean;
}

/**
 * Compute the upper "normal" bound for latency values using Tukey's IQR fence:
 * Q3 + 1.5 * IQR. Values above it are treated as high-dispersion outliers and
 * hidden by default. Returns null when there is not enough spread to filter.
 */
function computeOutlierCeiling(data: HourlyQueryLatencyResponse): number | null {
  const values: number[] = [];
  for (const series of data.series) {
    for (const value of series.median_latency) {
      if (value !== null && value > 0) {
        values.push(value);
      }
    }
  }
  if (values.length < 4) {
    return null;
  }
  values.sort((a: number, b: number) => a - b);

  const q1 = values[Math.floor((values.length - 1) * 0.25)];
  const q3 = values[Math.floor((values.length - 1) * 0.75)];
  const iqr = q3 - q1;
  if (iqr <= 0) {
    return null;
  }
  return q3 + 1.5 * iqr;
}

function HourlyQueryLatencyChart({ data, showAll }: HourlyQueryLatencyChartProps): React.JSX.Element {
  const { t } = useTranslation();
  const { colorScheme } = useColorScheme();
  const gridColor = chartGridColor(colorScheme);
  const tickColor = chartTextColor(colorScheme);
  const { width, containerRef } = useContainerWidth({ debounceTimeout: 100 });
  const maxCount = React.useMemo(() => maxQueryCount(data), [data]);
  const outlierCeiling = showAll ? null : computeOutlierCeiling(data);

  // Order the series (and therefore the legend labels) by total query count,
  // highest first.
  const series = React.useMemo(
    () =>
      [...data.series].sort((a, b) => sumCounts(b.query_count) - sumCounts(a.query_count)),
    [data.series],
  );

  // A point is hidden when it is a non-positive (e.g. 1ms) or high-dispersion
  // outlier and "show all" is off. Groups whose every point is hidden get a
  // strike-through legend label via dataset.hidden.
  const shouldHide = (value: number): boolean => {
    if (showAll) {
      return false;
    }
    return value <= 1 || (outlierCeiling !== null && value > outlierCeiling);
  };

  // A negative scale minimum creates room below the zero line for the lower
  // half of bubbles whose center is near zero. Hide those negative labels so
  // the axis still reads as latency in milliseconds.
  let maxVisibleLatency = 0;
  for (const series of data.series) {
    for (const value of series.median_latency) {
      if (value !== null && value > maxVisibleLatency && !shouldHide(value)) {
        maxVisibleLatency = value;
      }
    }
  }
  const minLatency = maxVisibleLatency > 0 ? -maxVisibleLatency * Y_BOTTOM_PADDING_RATIO : 0;

  return (
    <Box ref={containerRef} sx={{ height: 260 }}>
      <Bubble
        data={{
          datasets: series.map((series) => {
            const groupColor = colorForName(series.group);
            const rawPoints: LatencyPoint[] = series.median_latency
              .map((value, hourIndex) => {
                const count = series.query_count[hourIndex] ?? null;
                return {
                  x: hourLabel(data.hours[hourIndex] ?? ''),
                  y: value,
                  queryCount: count,
                };
              })
              .filter((point): point is LatencyPoint => point.y !== null);

            const visiblePoints = rawPoints.filter((point) => !shouldHide(point.y));
            const allHidden = rawPoints.length > 0 && visiblePoints.length === 0;

            return {
              label: series.group,
              data: visiblePoints,
              hidden: allHidden,
              backgroundColor: groupColor,
              borderColor: groupColor,
              radius: (context) => {
                const area = context.chart.chartArea as PlotArea | undefined;
                if (!area) {
                  return MIN_BUBBLE_RADIUS;
                }
                const raw = context.raw as LatencyPoint | null | undefined;
                const { min, max } = radiusRangeForArea(area, data.hours.length);
                return radiusForCount(raw?.queryCount, min, max, maxCount);
              },
              clip: 0,
            };
          }),
        }}
        options={{
          animation: {
            duration: 400,
          },
          maintainAspectRatio: false,
          scales: {
            x: {
              type: 'category',
              offset: true,
              ticks: { color: tickColor },
              grid: { color: gridColor },
            },
            y: {
              min: minLatency,
              // Leave headroom above the largest value so the topmost bubble is
              // fully drawn inside the chart area and is not clipped by its edge.
              grace: '35%',
              ticks: {
                color: tickColor,
                font: { size: 11, weight: 400 },
                padding: 4,
                callback: (value) => (Number(value) < 0 ? '' : String(value)),
              },
              grid: { color: gridColor, tickColor: gridColor, tickLength: 10 },
              border: { display: true, color: gridColor, width: 1 },
              title: {
                display: true,
                text: t('Latency (ms)'),
                color: tickColor,
                font: { size: 11, weight: 500 },
              },
            },
          },
          plugins: {
            legend: {
              position: width < 420 ? 'bottom' : 'right',
              labels: {
                usePointStyle: true,
                pointStyle: 'circle',
                boxWidth: 10,
                boxHeight: 7,
              },
            },
            tooltip: {
              callbacks: {
                title: (context): string => context[0]?.label ?? '',
                label: (context): string => {
                  const latency = Number(context.parsed.y);
                  const raw = context.raw as { queryCount?: number | null } | null;
                  const count = raw?.queryCount ?? 0;
                  return `${context.dataset.label}: ${latency} ms (${count} ${t('CountUnit')})`;
                },
              },
            },
          },
        }}
      />
    </Box>
  );
}

export function HourlyQueryLatencyCard(): React.JSX.Element {
  const { checkSessionError } = useUser();
  const [data, setData] = React.useState<HourlyQueryLatencyResponse | null>(null);
  const [loading, setLoading] = React.useState<boolean>(true);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [showAll, setShowAll] = React.useState<boolean>(false);
  const { t } = useTranslation();
  const isMounted = React.useRef(true);

  React.useEffect(() => {
    isMounted.current = true;
    let retryTimer: number | undefined;
    const fetchData = async (): Promise<void> => {
      if (!isMounted.current) {
        return;
      }

      const ret = await smartdnsServer.GetHourlyQueryLatency();
      if (!isMounted.current) {
        return;
      }
      if (ret.error) {
        await checkSessionError?.(ret.error);
        setErrorMsg(smartdnsServer.getErrorMessage(ret.error));
        window.clearTimeout(retryTimer);
        retryTimer = window.setTimeout(() => { void fetchData(); }, 3000);
        return;
      }

      if (ret.data === null || ret.data === undefined) {
        return;
      }

      setData(ret.data);
      setLoading(false);
      setErrorMsg(null);
    };

    void fetchData();
    const fetchTimer = setInterval(fetchData, 60000);

    return (): void => {
      clearInterval(fetchTimer);
      window.clearTimeout(retryTimer);
      isMounted.current = false;
    };
  }, [checkSessionError]);

  return (
    <Box>
      <CardLoading
        title={t('Query Latency by Server Group')}
        titleAction={
          <FormControlLabel
            control={
              <Switch
                size="small"
                checked={showAll}
                onChange={(): void => {
                  setShowAll((previous: boolean) => !previous);
                }}
              />
            }
            label={t('Show All')}
          />
        }
        isLoading={loading}
        errorMsg={errorMsg}
      >
        {data ? <HourlyQueryLatencyChart data={data} showAll={showAll} /> : null}
      </CardLoading>
    </Box>
  );
}
