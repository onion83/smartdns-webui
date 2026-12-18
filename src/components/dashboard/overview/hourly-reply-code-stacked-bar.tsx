"use client";

import * as React from 'react';
import Box from '@mui/material/Box';
import type { SxProps } from '@mui/material/styles';
import { useColorScheme, useTheme } from '@mui/material/styles';
import { Chart, registerables } from 'chart.js';
import { Bar } from 'react-chartjs-2';
import { useTranslation } from 'react-i18next';

import { useUser } from '@/hooks/use-user';
import { chartGridColor } from '@/lib/chart-colors';
import { smartdnsServer } from '@/lib/backend/server';
import type { HourlyReplyCodeStatsResponse } from '@/lib/backend/server';

import { CardLoading } from './card-loading';

Chart.register(...registerables);

// Special synthetic code used by the backend to bucket blocked queries
// (is_blocked = 1) separately from their DNS reply code. 65535 is outside the
// 12-bit DNS RCODE range, so it can never collide with a real reply code.
const BLOCKED_CODE = 65535;

// Standard DNS RCODEs. Unknown codes fall back to "CODE(n)".
const RCODE_NAMES: Record<number, string> = {
  0: 'NOERROR',
  1: 'FORMERR',
  2: 'SERVFAIL',
  3: 'NXDOMAIN',
  4: 'NOTIMP',
  5: 'REFUSED',
  6: 'YXDOMAIN',
  7: 'YXRRSET',
  8: 'NXRRSET',
  9: 'NOTAUTH',
  10: 'NOTZONE',
  16: 'BADVERS',
};

function replyCodeName(code: number): string {
  return RCODE_NAMES[code] ?? `RCODE(${code})`;
}

// Blocked queries always use a dedicated color that is excluded from the
// palette assigned to DNS reply codes.
const BLOCKED_COLOR = '#CD5C5C';

const REPLY_CODE_PALETTE = [
  '#78c353', '#f28e2c', '#4e79a7', '#edc949', '#af7aa1',
  '#17becf', '#59a14f', '#9c755f', '#ff9da7', '#bcbd22',
  '#76b7b2', '#bab0ab',
].filter((color: string) => color.toLowerCase() !== BLOCKED_COLOR.toLowerCase());

/**
 * Assign a distinct color to each reply-code series. The blocked bucket keeps
 * its reserved color; every other code takes the next palette color (or a
 * golden-angle hue once the palette is exhausted), so no other code can ever
 * collide with the blocked color or with another code.
 */
function buildReplyCodeColors(codes: number[]): Map<number, string> {
  const colors = new Map<number, string>();
  let paletteIndex = 0;
  for (const code of codes) {
    if (code === BLOCKED_CODE) {
      colors.set(code, BLOCKED_COLOR);
      continue;
    }
    let color: string;
    if (paletteIndex < REPLY_CODE_PALETTE.length) {
      color = REPLY_CODE_PALETTE[paletteIndex];
    } else {
      let hue = (paletteIndex * 137.508 + 200) % 360;
      // Avoid red hues that could be mistaken for the blocked color.
      while (hue < 25 || hue > 335) {
        hue = (hue + 37) % 360;
      }
      color = `hsl(${Math.round(hue)}, 65%, 55%)`;
    }
    paletteIndex += 1;
    colors.set(code, color);
  }
  return colors;
}

function replyCodeLabel(code: number, t: (key: string) => string): string {
  return code === BLOCKED_CODE ? t('Blocked') : replyCodeName(code);
}

function hourLabel(hour: string): string {
  return hour.slice(11, 16);
}

interface HourlyReplyCodeChartProps {
  data: HourlyReplyCodeStatsResponse;
}

function HourlyReplyCodeChart({ data }: HourlyReplyCodeChartProps): React.JSX.Element {
  const { t } = useTranslation();
  const theme = useTheme();
  const { colorScheme } = useColorScheme();
  const gridColor = chartGridColor(colorScheme);
  const codeColors = buildReplyCodeColors(data.series.map((series) => series.reply_code));

  return (
    <Box sx={{ height: 300 }}>
      <Bar
        data={{
          labels: data.hours.map((hour: string) => hourLabel(hour)),
          datasets: data.series.map((series) => ({
            label: replyCodeLabel(series.reply_code, t),
            data: series.counts,
            backgroundColor: codeColors.get(series.reply_code) ?? REPLY_CODE_PALETTE[0],
            borderColor: codeColors.get(series.reply_code) ?? REPLY_CODE_PALETTE[0],
            borderWidth: 1,
            stack: 'reply-code',
          })),
        }}
        options={{
          animation: {
            duration: 400,
          },
          maintainAspectRatio: false,
          scales: {
            x: {
              stacked: true,
              grid: { color: gridColor },
            },
            y: {
              stacked: true,
              beginAtZero: true,
              grid: { color: gridColor },
              title: {
                display: true,
                text: t('Query Count'),
                color: theme.palette.text.secondary,
              },
            },
          },
          plugins: {
            legend: {
              position: 'right',
              labels: {
                usePointStyle: true,
                pointStyle: 'rect',
                boxWidth: 8,
                boxHeight: 8,
              },
            },
            tooltip: {
              callbacks: {
                label: (context): string => {
                  const value = Number(context.parsed.y);
                  return `${context.dataset.label}: ${value}`;
                },
              },
            },
          },
        }}
      />
    </Box>
  );
}

export function HourlyReplyCodeStackedBarCard({ sx }: { sx?: SxProps }): React.JSX.Element {
  const { checkSessionError } = useUser();
  const [data, setData] = React.useState<HourlyReplyCodeStatsResponse | null>(null);
  const [loading, setLoading] = React.useState<boolean>(true);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const { t } = useTranslation();
  const isMounted = React.useRef(true);

  React.useEffect(() => {
    const fetchData = async (): Promise<void> => {
      if (!isMounted.current) {
        return;
      }

      const ret = await smartdnsServer.GetHourlyReplyCodeStats();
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
      <CardLoading title={t('Reply Code Distribution')} isLoading={loading} errorMsg={errorMsg}>
        {data ? <HourlyReplyCodeChart data={data} /> : null}
      </CardLoading>
    </Box>
  );
}
