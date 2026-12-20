'use client';

import * as React from 'react';
import Box from '@mui/material/Box';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import { MobileNav } from './mobile-nav';
import { MainToolBar } from './main-toolbar';
import { ServerUptime } from './server-uptime';
import { Typography } from '@mui/material';
import { MenuOutlined } from '@mui/icons-material';
import { useTheme } from '@mui/material/styles';
import useMediaQuery from '@mui/material/useMediaQuery';

interface MainNavProps {
  pageTitle: string;
  onRestarted?: () => void;
}

export function MainNav({ pageTitle, onRestarted }: MainNavProps): React.JSX.Element {
  const [openNav, setOpenNav] = React.useState<boolean>(false);
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('lg'));
  const [showTitle, setShowTitle] = React.useState(!isMobile);
  const headerRef = React.useRef<HTMLDivElement>(null);
  const menuRef = React.useRef<HTMLButtonElement>(null);
  const titleRef = React.useRef<HTMLDivElement>(null);
  const titleMeasureRef = React.useRef<HTMLSpanElement>(null);
  const uptimeRef = React.useRef<HTMLSpanElement>(null);
  const toolsRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const header = headerRef.current;
    const title = titleRef.current;
    if (!header || !title) return;

    const measure = () => {
      const style = window.getComputedStyle(header);
      const padding = (Number.parseFloat(style.paddingLeft) || 0) + (Number.parseFloat(style.paddingRight) || 0);
      const gap = (Number.parseFloat(style.columnGap || style.gap || '0') || 0) * 2;
      const occupied = padding + gap
        + (menuRef.current?.offsetWidth ?? 0)
        + (uptimeRef.current?.offsetWidth ?? 0)
        + (toolsRef.current?.offsetWidth ?? 0)
        + 8;
      const titleWidth = titleMeasureRef.current?.offsetWidth ?? title.scrollWidth ?? 0;
      setShowTitle(header.clientWidth - occupied >= titleWidth);
    };

    measure();
    window.addEventListener('resize', measure);
    window.addEventListener('orientationchange', measure);
    if (typeof ResizeObserver === 'undefined') {
      return () => {
        window.removeEventListener('resize', measure);
        window.removeEventListener('orientationchange', measure);
      };
    }

    const observer = new ResizeObserver(measure);
    observer.observe(header);
    for (const node of [uptimeRef.current, toolsRef.current, menuRef.current]) {
      if (node) observer.observe(node);
    }
    return () => {
      window.removeEventListener('resize', measure);
      window.removeEventListener('orientationchange', measure);
      observer.disconnect();
    };
  }, [isMobile, pageTitle]);

  return (
    <React.Fragment>
      <Box
        component="header"
        sx={{
          color: 'var(--mui-palette-toolbar-title-color)',
          borderBottom: '1px solid var(--mui-palette-divider)',
          backgroundColor: 'var(--mui-palette-toolbar-title-background)',
          position: 'sticky',
          top: 0,
          zIndex: 'var(--mui-zIndex-appBar)',
        }}
      >
        <Stack
          ref={headerRef}
          direction="row"
          spacing={2}
          sx={{
            alignItems: 'center',
            justifyContent: 'space-between',
            minHeight: '64px',
            px: 2,
            overflow: 'hidden',
          }}
        >
          <Stack sx={{ alignItems: 'center', minWidth: 0, flex: '0 1 auto' }} direction="row" spacing={2}>
            <IconButton
              ref={menuRef}
              onClick={(): void => {
                setOpenNav(true);
              }}
              sx={{ display: { lg: 'none' }, flexShrink: 0 }}
            >
              <MenuOutlined />
            </IconButton>
            <Stack
              ref={titleRef}
              sx={{
                minWidth: 0,
                width: showTitle ? 'auto' : 0,
                overflow: 'hidden',
                opacity: showTitle ? 1 : 0,
                flexShrink: 1,
                transition: 'opacity 120ms',
              }}
            >
              <Typography variant="h5" noWrap>
                {pageTitle}
              </Typography>
            </Stack>
            <Typography
              ref={titleMeasureRef}
              component="span"
              variant="h5"
              noWrap
              sx={{ position: 'absolute', visibility: 'hidden', pointerEvents: 'none', left: -9999, top: 0 }}
            >
              {pageTitle}
            </Typography>
          </Stack>
          <Box
            ref={uptimeRef}
            component="span"
            sx={{
              display: { xs: 'block', lg: 'none' },
              flexShrink: 0,
            }}
          >
            <ServerUptime />
          </Box>
          <Box
            ref={toolsRef}
            sx={{
              display: isMobile ? 'inline-flex' : 'flex',
              alignItems: 'center',
              maxWidth: isMobile ? '110px' : undefined,
              minWidth: isMobile ? 'auto' : undefined,
              overflowX: isMobile ? 'scroll' : 'visible',
              scrollbarWidth: 'none',
              '&::-webkit-scrollbar': { display: 'none' },
              msOverflowStyle: 'none',
              flexShrink: 0,
            }}
          >
            <MainToolBar onRestarted={onRestarted} />
          </Box>
        </Stack>
      </Box>
      <MobileNav
        onClose={() => {
          setOpenNav(false);
        }}
        open={openNav}
        OnClickItem={() => {
          setOpenNav(false);
        }}
      />
    </React.Fragment>
  );
}
