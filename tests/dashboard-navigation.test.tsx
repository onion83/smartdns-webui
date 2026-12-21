import * as React from 'react';
import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
const state = vi.hoisted(() => ({pathname: '/dashboard', visibility: new Map<string, boolean>()}));
vi.mock('next/navigation', () => ({usePathname: () => state.pathname}));
vi.mock('next/link', () => ({default: ({children, href}: {children: React.ReactNode; href: string}) => <a href={href}>{children}</a>}));
vi.mock('react-i18next', () => ({useTranslation: () => ({t: (value: string) => value})}));
vi.mock('@/hooks/use-user', () => ({useUser: () => ({user: {sideNavVisibility: state.visibility}})}));
vi.mock('@/components/core/logo', () => ({Logo: () => <span>logo</span>}));
vi.mock('@/components/dashboard/layout/server-uptime', () => ({ServerUptime: () => <span>uptime</span>}));
vi.mock('@/components/dashboard/layout/main-nav', () => ({MainNav: ({pageTitle}: {pageTitle: string}) => <h1>{pageTitle}</h1>}));
vi.mock('@/components/dashboard/layout/footer', () => ({default: () => null}));
import ClientLayout from '@/components/dashboard/layout/client-layout';
afterEach(() => {cleanup(); state.pathname = '/dashboard'; state.visibility.clear();});

test('hiding the active navigation item does not change Hook order or lose the page title', () => {
  const view = render(<ClientLayout>dashboard</ClientLayout>);
  expect(screen.getByRole('heading', {level: 1}).textContent).toBe('Dashboard');
  state.visibility.set('dashboard', false);
  view.rerender(<ClientLayout>dashboard</ClientLayout>);
  expect(screen.getByRole('heading', {level: 1}).textContent).toBe('Dashboard');
});

test('navigation updates the header title directly from the current route', () => {
  const view = render(<ClientLayout>content</ClientLayout>);
  state.pathname = '/dashboard/settings';
  view.rerender(<ClientLayout>content</ClientLayout>);
  expect(screen.getByRole('heading', {level: 1}).textContent).toBe('Settings');
});
