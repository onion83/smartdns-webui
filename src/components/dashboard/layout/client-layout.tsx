"use client";

import * as React from 'react';
import Box from '@mui/material/Box';
import Container from '@mui/material/Container';
import Footer from './footer';

import { usePathname } from 'next/navigation';
import { navItems } from './config';
import { isNavItemActive } from '@/lib/is-nav-item-active';
import { MainNav } from '@/components/dashboard/layout/main-nav';
import { SideNav } from '@/components/dashboard/layout/side-nav';
import { useTranslation } from 'react-i18next';

interface LayoutProps {
  children: React.ReactNode;
}

export default function ClientLayout({ children }: LayoutProps): React.JSX.Element {
  const [uptimeKey, setUptimeKey] = React.useState(0);
  const { t } = useTranslation();

  const pathname = usePathname();
  const active = navItems.find((item) => isNavItemActive({ ...item, pathname }));
  const pageTitle = active ? t(active.title) : '';

  const handleRestarted = React.useCallback((): void => {
    setUptimeKey((k) => k + 1);
  }, []);

  return (
    <Box
      sx={{
        bgcolor: 'var(--mui-palette-background-default)',
        display: 'flex',
        flexDirection: 'column',
        position: 'relative',
        minHeight: '100%',
      }}
    >
      <SideNav uptimeKey={uptimeKey} />
      <Box sx={{ display: 'flex', flex: '1 1 auto', flexDirection: 'column', pl: { lg: 'var(--SideNav-width)' } }}>
        <MainNav pageTitle={pageTitle} onRestarted={handleRestarted} />
        <Container maxWidth={false} sx={{ pt: '16px', pb: '32px' }}>
          {children}
        </Container>
        <Footer />
      </Box>
    </Box>
  );
}
