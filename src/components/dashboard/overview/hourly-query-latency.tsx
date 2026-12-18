"use client";

import * as React from 'react';
import Box from '@mui/material/Box';
import FormControlLabel from '@mui/material/FormControlLabel';
import Switch from '@mui/material/Switch';
import type { SxProps } from '@mui/material/styles';
import { useColorScheme, useTheme } from '@mui/material/styles';
import { Chart, registerables } from 'chart.js';
import { Bubble } from 'react-chartjs-2';
import { useTranslation } from 'react-i18next';

import { useUser } from '@/hooks/use-user';
import { chartGridColor, colorForName } from '@/lib/chart-colors';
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

/**
 * Map a query count to a bubble radius. Square-root scaling keeps the bubble
 * area roughly proportional to the count, so large values do not dwarf small
 * ones. Counts are normalized against the maximum across all series/hours.
 */
function sumCounts(counts: (number | null)[]): number {
  return counts.reduce((total: number, value) => total + (value ?? 0), 0);
}

function buildRadiusScaler(data: HourlyQueryLatencyResponse): (count: number) => number {
  let maxCount = 0;
  for (const series of data.series) {
    for (const count of series.query_count) {
      if (count !== null && count > maxCount) {
        maxCount = count;
      }
    }
  }

  if (maxCount <= 0) {
    return () => MIN_BUBBLE_RADIUS;
  }

  const maxSqrt = Math.sqrt(maxCount);
  return (count: number): number => {
    const ratio = Math.sqrt(Math.max(count, 0)) / maxSqrt;
    return MIN_BUBBLE_RADIUS + ratio * (MAX_BUBBLE_RADIUS - MIN_BUBBLE_RADIUS);
  };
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
  const theme = useTheme();
  const { colorScheme } = useColorScheme();
  const gridColor = chartGridColor(colorScheme);
  const radiusScaler = buildRadiusScaler(data);
  const outlierCeiling = showAll ? null : computeOutlierCeiling(data);

  // Order the series (and therefore the legend labels) by total query count,
  // highest first.
  const series = React.useMemo(
    () =>
      data.series.toSorted((a, b) => sumCounts(b.query_count) - sumCounts(a.query_count)),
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

  return (
    <Box sx={{ height: 300 }}>
      <Bubble
        data={{
          datasets: series.map((series) => {
            const groupColor = colorForName(series.group);
            const rawPoints = series.median_latency
              .map((value, hourIndex) => {
                const count = series.query_count[hourIndex] ?? null;
                return {
                  x: hourLabel(data.hours[hourIndex] ?? ''),
                  y: value,
                  r: count !== null && count > 0 ? radiusScaler(count) : MIN_BUBBLE_RADIUS,
                  queryCount: count,
                };
              })
              .filter((point) => point.y !== null);

            const visiblePoints = rawPoints.filter((point) => !shouldHide(point.y as number));
            const allHidden = rawPoints.length > 0 && visiblePoints.length === 0;

            return {
              label: series.group,
              data: visiblePoints,
              hidden: allHidden,
              backgroundColor: groupColor,
              borderColor: groupColor,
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
              grid: { color: gridColor },
            },
            y: {
              beginAtZero: true,
              // Leave headroom above the largest value so the topmost bubble is
              // fully drawn inside the chart area and is not clipped by its edge.
              grace: '35%',
              grid: { color: gridColor },
              title: {
                display: true,
                text: t('Latency (ms)'),
                color: theme.palette.text.secondary,
              },
            },
          },
          plugins: {
            legend: {
              position: 'right',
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
                  return `${context.dataset.label}: ${latency} ms (${count} ${t('Count')})`;
                },
              },
            },
          },
        }}
      />
    </Box>
  );
}

export function HourlyQueryLatencyCard({ sx }: { sx?: SxProps }): React.JSX.Element {
  const { checkSessionError } = useUser();
  const [data, setData] = React.useState<HourlyQueryLatencyResponse | null>(null);
  const [loading, setLoading] = React.useState<boolean>(true);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [showAll, setShowAll] = React.useState<boolean>(false);
  const { t } = useTranslation();
  const isMounted = React.useRef(true);

  React.useEffect(() => {
    const fetchData = async (): Promise<void> => {
      if (!isMounted.current) {
        return;
      }

      const ret = await smartdnsServer.GetHourlyQueryLatency();
      if (ret.error) {
        await checkSessionError?.(ret.error);
        setErrorMsg(smartdnsServer.getErrorMessage(ret.error));
        setTimeout(fetchData, 3000);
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
      isMounted.current = false;
    };
  }, [checkSessionError]);

  return (
    <Box sx={sx}>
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
