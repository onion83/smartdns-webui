"use client";

import * as React from 'react';
import Box from '@mui/material/Box';
import FormControlLabel from '@mui/material/FormControlLabel';
import Switch from '@mui/material/Switch';
import { useColorScheme, useTheme } from '@mui/material/styles';
import { chartGridColor } from '@/lib/chart-colors';
import { smartdnsServer } from '@/lib/backend/server';
import type { HourlyQueryCountResponse } from '@/lib/backend/server';
import { useUser } from '@/hooks/use-user';
import { CardLoading } from './card-loading';
import { Chart, registerables } from 'chart.js';
import { useTranslation } from 'react-i18next';
import { Line } from 'react-chartjs-2';

Chart.register(...registerables);

const FETCH_HOURS = 48;
const DISPLAY_HOURS = 24;
const YESTERDAY_COLOR = '#06AAD6';

function hourMinuteLabel(hour: string): string {
  const date = new Date(hour);
  const hours = date.getHours().toString().padStart(2, '0');
  const minutes = date.getMinutes().toString().padStart(2, '0');
  return `${hours}:${minutes}`;
}

/** Key for the same hour-of-day one day earlier (matches backend hour labels). */
function previousDayKey(hour: string): string {
  const date = new Date(hour);
  date.setDate(date.getDate() - 1);
  const y = date.getFullYear();
  const m = (date.getMonth() + 1).toString().padStart(2, '0');
  const d = date.getDate().toString().padStart(2, '0');
  const hh = date.getHours().toString().padStart(2, '0');
  const mm = date.getMinutes().toString().padStart(2, '0');
  return `${y}-${m}-${d} ${hh}:${mm}:00`;
}

export interface HourlyQueryCountProps {
  queryCount: HourlyQueryCountResponse;
  compareYesterday: boolean;
  onToggleCompare: () => void;
  setTitle: (title: string) => void;
  setTitleAction: (action: React.ReactNode) => void;
}

function HourlyQueryCountTable({
  queryCount,
  compareYesterday,
  onToggleCompare,
  setTitle,
  setTitleAction,
}: HourlyQueryCountProps): React.JSX.Element {
  const { t } = useTranslation();
  const theme = useTheme();
  const { colorScheme } = useColorScheme();
  const gridColor = chartGridColor(colorScheme);

  // Data is newest-first. Show the most recent 24 hours; the preceding window
  // supplies yesterday's same-time counts (matched by hour-of-day, gap-safe).
  const allBuckets = queryCount.hourly_query_count;
  const todayBuckets = React.useMemo(() => allBuckets.slice(0, DISPLAY_HOURS), [allBuckets]);
  const yesterdayCounts = React.useMemo(() => {
    const byHour = new Map<string, number>();
    for (const item of allBuckets) {
      byHour.set(item.hour, item.query_count);
    }
    return todayBuckets.map((item) => byHour.get(previousDayKey(item.hour)) ?? null);
  }, [allBuckets, todayBuckets]);

  React.useEffect(() => {
    setTitle("Hourly Query Count");
    setTitleAction(
      <FormControlLabel
        control={
          <Switch
            size="small"
            checked={compareYesterday}
            onChange={onToggleCompare}
          />
        }
        label={t('Compare Yesterday')}
      />
    );
  }, [setTitle, setTitleAction, compareYesterday, onToggleCompare, t]);

  const datasets: {
    label: string;
    data: (number | null)[];
    fill: false;
    borderColor: string;
    backgroundColor: string;
    tension: number;
    pointRadius: number;
  }[] = [
    {
      label: t("Today"),
      data: todayBuckets.map((item) => item.query_count),
      fill: false,
      borderColor: theme.palette.primary.main,
      backgroundColor: theme.palette.primary.main,
      tension: 0.1,
      pointRadius: 2,
    },
  ];

  if (compareYesterday) {
    datasets.push({
      label: t("Yesterday"),
      data: yesterdayCounts,
      fill: false,
      borderColor: YESTERDAY_COLOR,
      backgroundColor: YESTERDAY_COLOR,
      tension: 0.1,
      pointRadius: 2,
    });
  }

  return (<Box sx={{ height: 260 }}>
    <Line
      data={{
        labels: todayBuckets.map((item) => hourMinuteLabel(item.hour)),
        datasets,
      }}
      options={{
        animation: {
          duration: 400,
        },
        scales: {
          x: {
            reverse: true,
            ticks: {},
            grid: { color: gridColor },
          },
          y: {
            beginAtZero: true,
            // Leave headroom above the peak so the line does not touch the top
            // edge of the chart area.
            grace: '25%',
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
            display: compareYesterday,
            position: 'bottom',
          },
          tooltip: {
            displayColors: compareYesterday,
          },
        },
        maintainAspectRatio: false,
      }}
    />
  </Box>);
}

export function HourlyQueryCountCard(): React.JSX.Element {
  const { checkSessionError } = useUser();
  const [queryCount, setQueryCount] = React.useState<HourlyQueryCountResponse | null>(null);
  const [loading, setLoading] = React.useState<boolean>(true);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [compareYesterday, setCompareYesterday] = React.useState<boolean>(true);
  const { t } = useTranslation();
  const [title, setTitle] = React.useState<string>("");
  const [titleAction, setTitleAction] = React.useState<React.ReactNode | null>(null);
  const isMounted = React.useRef(true);

  const handleToggleCompare = React.useCallback((): void => {
    setCompareYesterday((previous: boolean) => !previous);
  }, []);

  React.useEffect(() => {
    isMounted.current = true;
    let retryTimer: number | undefined;
    const fetchData = async (): Promise<void> => {
      if (!isMounted.current) {
        return;
      }

      const data = await smartdnsServer.GetHourlyQueryCount(FETCH_HOURS);
      if (!isMounted.current) {
        return;
      }
      if (data.error) {
        await checkSessionError?.(data.error);
        setErrorMsg(smartdnsServer.getErrorMessage(data.error));
        window.clearTimeout(retryTimer);
        retryTimer = window.setTimeout(() => { void fetchData(); }, 3000);
        return;
      }

      if (data.data === null || data.data === undefined) {
        return;
      }

      setQueryCount(data.data);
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

  return (<Box>
    <CardLoading title={t(title)}
      titleAction={titleAction}
      isLoading={loading}
      errorMsg={errorMsg}>
      {queryCount ? <HourlyQueryCountTable queryCount={queryCount}
        compareYesterday={compareYesterday}
        onToggleCompare={handleToggleCompare}
        setTitle={setTitle} setTitleAction={setTitleAction} /> : null}
    </CardLoading>
  </Box>);
}
