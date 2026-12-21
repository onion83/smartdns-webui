"use client";

import * as React from 'react';
import { startPolling } from '@/lib/polling';
import Box from '@mui/material/Box';
import { smartdnsServer } from '@/lib/backend/server';
import type { DomainGroupQueryCount } from '@/lib/backend/server';
import { useUser } from '@/hooks/use-user';
import { colorsForNames } from '@/lib/chart-colors';
import { CardLoading } from './card-loading';
import { Chart, registerables } from 'chart.js';
import { Pie } from 'react-chartjs-2';
import { useTranslation } from 'react-i18next';

Chart.register(...registerables);

export interface DomainGroupPieProps {
  groups: DomainGroupQueryCount[];
}

function DomainGroupPieChart({ groups }: DomainGroupPieProps): React.JSX.Element {
  const { t } = useTranslation();

  const total = groups.reduce((sum: number, group: DomainGroupQueryCount) => sum + group.query_count, 0);
  const colors = colorsForNames(groups.map((group: DomainGroupQueryCount) => group.group));

  return (
    <Box sx={{ height: 260, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <Pie
        data={{
          labels: groups.map((group: DomainGroupQueryCount) => group.group),
          datasets: [
            {
              label: t('Query Count'),
              data: groups.map((group: DomainGroupQueryCount) => group.query_count),
              backgroundColor: colors,
            },
          ],
        }}
        options={{
          animation: {
            duration: 400,
          },
          maintainAspectRatio: false,
          plugins: {
            legend: {
              position: 'right',
            },
            tooltip: {
              callbacks: {
                label: (context): string => {
                  const value = Number(context.parsed);
                  const percent = total > 0 ? ((value / total) * 100).toFixed(1) : '0.0';
                  return `${context.label}: ${value} (${percent}%)`;
                },
              },
            },
          },
        }}
      />
    </Box>
  );
}

export function DomainGroupPieCard(): React.JSX.Element {
  const { checkSessionError } = useUser();
  const [groups, setGroups] = React.useState<DomainGroupQueryCount[]>([]);
  const [loading, setLoading] = React.useState<boolean>(true);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const { t } = useTranslation();

  React.useEffect(() => startPolling(async (signal) => {
    const data = await smartdnsServer.GetDomainGroupQueryCount(signal);
    if (signal.aborted) return false;
    if (data.error) {
      setErrorMsg(smartdnsServer.getErrorMessage(data.error));
      await checkSessionError?.(data.error);
      return false;
    }
    if (!data.data) return false;
    setGroups(data.data);
    setErrorMsg(null);
    setLoading(false);
    return true;
  }), [checkSessionError]);

  return (
    <CardLoading title={t('Server Group Query Ratio')} isLoading={loading} errorMsg={errorMsg}>
      <DomainGroupPieChart groups={groups} />
    </CardLoading>
  );
}
