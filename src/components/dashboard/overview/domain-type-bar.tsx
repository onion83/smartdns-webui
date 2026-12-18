"use client";

import * as React from 'react';
import Box from '@mui/material/Box';
import FormControlLabel from '@mui/material/FormControlLabel';
import Switch from '@mui/material/Switch';
import type { SxProps } from '@mui/material/styles';
import { useColorScheme } from '@mui/material/styles';
import { smartdnsServer } from '@/lib/backend/server';
import type { DomainTypeQueryCount, ServerError } from '@/lib/backend/server';
import { useUser } from '@/hooks/use-user';
import { chartGridColor } from '@/lib/chart-colors';
import { CardLoading } from './card-loading';
import { getDomainTypeName } from '@/components/dashboard/query-log/domain-type';
import { Chart, registerables } from 'chart.js';
import { Bar } from 'react-chartjs-2';
import { useTranslation } from 'react-i18next';

Chart.register(...registerables);

const TYPE_PALETTE = [
  '#4e79a7', '#f28e2c', '#e15759', '#76b7b2', '#59a14f', '#edc949',
  '#af7aa1', '#ff9da7', '#9c755f', '#bab0ab', '#17becf', '#bcbd22',
];

const TOP_N = 8;

// Compact metric-style count for axis ticks (e.g. 12K, 3.4M) so long numbers
// do not force the X-axis labels to rotate.
const compactCountFormatter = new Intl.NumberFormat('en', {
  notation: 'compact',
  maximumFractionDigits: 1,
});

function buildTypeColors(count: number): string[] {
  return Array.from({ length: count }, (_unused, index) => {
    if (index < TYPE_PALETTE.length) {
      return TYPE_PALETTE[index];
    }
    const hue = Math.round(index * 137.508) % 360;
    return `hsl(${hue}, 65%, 55%)`;
  });
}

interface TypeSlice {
  label: string;
  count: number;
}

/** Keep the top N record types and merge the rest into an "Other" slice. */
function buildSlices(types: DomainTypeQueryCount[], otherLabel: string): TypeSlice[] {
  const sorted = types
    .map((item: DomainTypeQueryCount) => ({
      label: getDomainTypeName(item.domain_type),
      count: item.query_count,
    }))
    .toSorted((a: TypeSlice, b: TypeSlice) => b.count - a.count);

  const top = sorted.slice(0, TOP_N);
  const rest = sorted.slice(TOP_N);
  if (rest.length > 0) {
    const otherCount = rest.reduce((sum: number, item: TypeSlice) => sum + item.count, 0);
    top.push({ label: `${otherLabel} (${rest.length})`, count: otherCount });
  }
  return top;
}

interface DomainTypeBarChartProps {
  types: DomainTypeQueryCount[];
  logScale: boolean;
}

function DomainTypeBarChart({ types, logScale }: DomainTypeBarChartProps): React.JSX.Element {
  const { t } = useTranslation();
  const { colorScheme } = useColorScheme();
  const gridColor = chartGridColor(colorScheme);
  const slices = buildSlices(types, t('Other'));
  const total = slices.reduce((sum: number, item: TypeSlice) => sum + item.count, 0);
  const colors = buildTypeColors(slices.length);

  // slices are already sorted by count descending; labels[0] renders at the
  // top of a horizontal bar chart, so the largest record type appears first.
  const chartSlices = slices;
  const chartColors = colors;

  return (
    <Box sx={{ height: 260 }}>
      <Bar
        data={{
          labels: chartSlices.map((item: TypeSlice) => item.label),
          datasets: [
            {
              label: t('Query Count'),
              data: chartSlices.map((item: TypeSlice) => item.count),
              backgroundColor: chartColors,
              borderColor: chartColors,
              borderWidth: 1,
            },
          ],
        }}
        options={{
          indexAxis: 'y',
          animation: {
            duration: 400,
          },
          maintainAspectRatio: false,
          scales: {
            x: {
              type: logScale ? 'logarithmic' : 'linear',
              ...(logScale ? { min: 1 } : { beginAtZero: true }),
              grid: { color: gridColor },
              ticks: {
                maxRotation: 0,
                callback: (value): string => compactCountFormatter.format(Number(value)),
              },
            },
            y: {
              grid: { color: gridColor },
            },
          },
          plugins: {
            legend: {
              display: false,
            },
            tooltip: {
              callbacks: {
                label: (context): string => {
                  const value = Number(context.parsed.x);
                  const percent = total > 0 ? ((value / total) * 100).toFixed(2) : '0.00';
                  return `${value} (${percent}%)`;
                },
              },
            },
          },
        }}
      />
    </Box>
  );
}

export function DomainTypeBarCard({ sx }: { sx?: SxProps }): React.JSX.Element {
  const { checkSessionError } = useUser();
  const [types, setTypes] = React.useState<DomainTypeQueryCount[]>([]);
  const [loading, setLoading] = React.useState<boolean>(true);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [logScale, setLogScale] = React.useState<boolean>(true);
  const { t } = useTranslation();

  React.useEffect(() => {
    const fetchData = async (): Promise<void> => {
      const data = await smartdnsServer.GetDomainTypeQueryCount();
      if (data.error) {
        await checkSessionError?.(data.error);
        setErrorMsg(smartdnsServer.getErrorMessage(data.error));
        return;
      }

      setTypes(data.data || []);
      setLoading(false);
    };

    fetchData().catch(async (error: unknown) => {
      await checkSessionError?.(error as ServerError);
    });
  }, [checkSessionError]);

  return (
    <Box sx={sx}>
      <CardLoading
        title={t('DNS Record Type Distribution')}
        titleAction={
          <FormControlLabel
            control={
              <Switch
                size="small"
                checked={logScale}
                onChange={(): void => {
                  setLogScale((previous: boolean) => !previous);
                }}
              />
            }
            label={t('Log Scale')}
          />
        }
        isLoading={loading}
        errorMsg={errorMsg}
      >
        <DomainTypeBarChart types={types} logScale={logScale} />
      </CardLoading>
    </Box>
  );
}
