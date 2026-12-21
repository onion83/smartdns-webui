"use client";

import { startPolling } from '@/lib/polling';
import { dayLabel, nextLocalMidnight } from '@/lib/dashboard-time';
import * as React from 'react';
import Box from '@mui/material/Box';
import { useColorScheme, useTheme } from '@mui/material/styles';
import { smartdnsServer } from '@/lib/backend/server';
import type { DailyQueryCountResponse } from '@/lib/backend/server';
import { useUser } from '@/hooks/use-user';
import { chartGridColor } from '@/lib/chart-colors';
import { CardLoading } from './card-loading';
import { type ActiveElement, Chart, type ChartEvent, registerables } from 'chart.js';
import { useTranslation } from 'react-i18next';
import { FindInPageOutlined } from '@mui/icons-material';
import { IconButton } from '@mui/material';
import { Line } from 'react-chartjs-2';
import annotationPlugin from 'chartjs-plugin-annotation';
import { paths } from '@/paths';
import { useRouter } from 'next/navigation';

Chart.register(...registerables);
Chart.register(annotationPlugin);

export interface DailyQueryCountProps {
  queryCount: DailyQueryCountResponse;
  setTitle: (title: string) => void;
  setTitleAction: (action: React.ReactNode) => void;
}

function DailyQueryCountTable({ queryCount, setTitle, setTitleAction }: DailyQueryCountProps): React.JSX.Element {
  const { t } = useTranslation();
  const router = useRouter();
  const theme = useTheme();
  const { colorScheme } = useColorScheme();
  const gridColor = chartGridColor(colorScheme);
  const myChartRef = React.useRef<Chart<'line'> | null>(null);
  const [isRangeReady, setIsRangeReady] = React.useState(false);
  const [selectedRange, setSelectedRange] = React.useState<{ start: number, end: number } | null>(null);

  React.useEffect(() => {
    setTitle("Daily Query Count");
    setTitleAction(
      <IconButton
        sx={{ p: '1px' }}
        onClick={(): void => {
          const queryCountList = queryCount.daily_query_count;
          const queryTimestamp = queryCount.query_timestamp;

          let start = selectedRange?.start ?? -1;
          let end = selectedRange?.end ?? -1;
          let includeNextRange = false;
          if (start > end) {
            [start, end] = [end, start];
          }

          if (start === -1) {
            start = 0;
          }

          if (end === -1) {
            end = queryCountList.length - 1;
            includeNextRange = true;
          }

          if (queryCountList.length === 0) {
            return;
          }

          const endDate = queryCountList[start].day;
          const startDate = queryCountList[end].day;
          

          const startTimestamp = new Date(`${startDate}T00:00:00`).getTime();
          let endTimestamp = new Date(`${endDate}T00:00:00`).getTime();

          let totalCount = 0;
          for (let i = end; i > start; i--) {
            totalCount += queryCountList[i].query_count;
          }

          if (startTimestamp === endTimestamp || includeNextRange) {
            totalCount += queryCountList[start].query_count;
            includeNextRange = true;
          }

          if (includeNextRange) {
            endTimestamp = nextLocalMidnight(endTimestamp);
          }

          if (endTimestamp > queryTimestamp) {
            endTimestamp = queryTimestamp;
          }

          const url = `${paths.dashboard.queryLog}?timestamp_before=${endTimestamp}&timestamp_after=${startTimestamp}&total_count=${totalCount}`;

          router.push(url);
        }}
      >
        <FindInPageOutlined />
      </IconButton>
    );
  }, [setTitle, setTitleAction, selectedRange, router, queryCount]);

  const handleClick = (event: ChartEvent, _elements: ActiveElement[], chart: Chart): void => {
    const xScale = chart.scales['x'];
    const x = xScale.getValueForPixel(event.x ?? 0) ?? 0;

    if (isRangeReady) {
      setSelectedRange(null);
      setIsRangeReady(false);
      return;
    }

    if (selectedRange === null) {
      setSelectedRange({ start: x, end: x });
      return;
    }

    setSelectedRange({ start: selectedRange.start, end: x });
    setIsRangeReady(true);
  };

  return (<Box
    sx={{
      height: 260,
    }}>
    <Line
      ref={myChartRef}
      data={{
        labels: queryCount.daily_query_count.map((data) => dayLabel(data.day)),
        datasets: [
          {
            label: t("Query Count"),
            data: queryCount.daily_query_count.map((data) => data.query_count),
            fill: false,
            borderColor: theme.palette.primary.main,
            tension: 0.1,
          }
        ],
      }}
      options={{
        animation: {
          duration: 400,
        },
        scales: {
          x: {
            reverse: true,
            grid: { color: gridColor },
          },
          y: {
            grid: { color: gridColor },
            border: { display: true, color: gridColor, width: 1 },
          },
        },
        layout: {
          padding: {
            right: 15,
          },
        },
        interaction: {
          intersect: false,
          mode: 'index',
        },
        plugins: {
          legend: {
            display: false
          },
          annotation: {
            annotations: {
              box1: {
                type: 'box',
                display: selectedRange !== null,
                xMin: selectedRange?.start ?? 0,
                xMax: selectedRange?.end ?? 0,
                backgroundColor: 'rgba(30, 30, 30, 0.25)'
              }
            }
          },
          tooltip: {
            displayColors: false,
          },
        },
        maintainAspectRatio: false,
        onClick: handleClick,
      }}
    />
  </Box>);
}

export function DailyQueryCountCard(): React.JSX.Element {
  const { checkSessionError } = useUser();
  const [queryCount, setQueryCount] = React.useState<DailyQueryCountResponse | null>(null);
  const [loading, setLoading] = React.useState<boolean>(true);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const { t } = useTranslation();
  const [title, setTitle] = React.useState<string>("");
  const [titleAction, setTitleAction] = React.useState<React.ReactNode | null>(null);

  React.useEffect(() => startPolling(async (signal) => {
    const data = await smartdnsServer.GetDailyQueryCount(signal);
    if (signal.aborted) return false;
    if (data.error) {
      setErrorMsg(smartdnsServer.getErrorMessage(data.error));
      await checkSessionError?.(data.error);
      return false;
    }
    if (!data.data) return false;
    setQueryCount(data.data);
    setLoading(false);
    setErrorMsg(null);
    return true;
  }), [checkSessionError]);

  return (<Box>
    <CardLoading title={t(title)}
      titleAction={titleAction}
      isLoading={loading}
      errorMsg={errorMsg}>
      {queryCount ? <DailyQueryCountTable queryCount={queryCount} setTitle={setTitle} setTitleAction={setTitleAction} /> : null}
    </CardLoading>
  </Box>);
}
