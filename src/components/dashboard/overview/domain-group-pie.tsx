"use client";

import * as React from 'react';
import Box from '@mui/material/Box';
import type { SxProps } from '@mui/material/styles';
import { smartdnsServer } from '@/lib/backend/server';
import type { DomainGroupQueryCount, ServerError } from '@/lib/backend/server';
import { useUser } from '@/hooks/use-user';
import { colorsForNames } from '@/lib/chart-colors';
import { CardLoading } from './card-loading';
import { Chart, registerables } from 'chart.js';
import { Pie } from 'react-chartjs-2';
import { useTranslation } from 'react-i18next';

Chart.register(...registerables);

export interface DomainGroupPieProps {
  groups: DomainGroupQueryCount[];
  sx?: SxProps;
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

export function DomainGroupPieCard(sx: SxProps): React.JSX.Element {
  const { checkSessionError } = useUser();
  const [groups, setGroups] = React.useState<DomainGroupQueryCount[]>([]);
  const [loading, setLoading] = React.useState<boolean>(true);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const { t } = useTranslation();

  React.useEffect(() => {
    const fetchData = async (): Promise<void> => {
      const data = await smartdnsServer.GetDomainGroupQueryCount();
      if (data.error) {
        await checkSessionError?.(data.error);
        setErrorMsg(smartdnsServer.getErrorMessage(data.error));
        return;
      }

      setGroups(data.data || []);
      setLoading(false);
    };

    fetchData().catch(async (error: unknown) => {
      await checkSessionError?.(error as ServerError);
    });
  }, [checkSessionError]);

  return (
    <Box sx={sx}>
      <CardLoading title={t('Server Group Query Ratio')} isLoading={loading} errorMsg={errorMsg}>
        <DomainGroupPieChart groups={groups} sx={sx} />
      </CardLoading>
    </Box>
  );
}
