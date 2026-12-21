import * as React from 'react';
import { afterEach, expect, test, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
const api = vi.hoisted(() => ({GetTopClients: vi.fn(), GetTopDomains: vi.fn(), GetDomainGroupQueryCount: vi.fn(), GetDomainTypeQueryCount: vi.fn(), getErrorMessage: (error: string) => error}));
vi.mock('@/lib/backend/server', () => ({smartdnsServer: api}));
const session = vi.hoisted(() => ({check: vi.fn(async () => {})}));
vi.mock('@/hooks/use-user', () => ({useUser: () => ({checkSessionError: session.check})}));
vi.mock('react-i18next', () => ({useTranslation: () => ({t: (value: string) => value})}));
vi.mock('react-chartjs-2', () => ({Pie: ({data}: {data: unknown}) => <div>{JSON.stringify(data)}</div>, Bar: ({data}: {data: unknown}) => <div>{JSON.stringify(data)}</div>}));
import { TopClientsCard } from '@/components/dashboard/overview/top-clients';
import { TopDomainsCard } from '@/components/dashboard/overview/top-domain';
import { DomainGroupPieCard } from '@/components/dashboard/overview/domain-group-pie';
import { DomainTypeBarCard } from '@/components/dashboard/overview/domain-type-bar';
afterEach(() => {cleanup(); vi.useRealTimers(); vi.resetAllMocks();});

test.each([
  [TopClientsCard, api.GetTopClients, [{client_ip: '192.168.1.10', query_count: 10}]],
  [TopDomainsCard, api.GetTopDomains, [{domain: 'example.org', query_count: 10}]],
  [DomainGroupPieCard, api.GetDomainGroupQueryCount, [{group: 'default', query_count: 10}]],
  [DomainTypeBarCard, api.GetDomainTypeQueryCount, [{domain_type: 1, query_count: 10}]],
] as const)('homepage panel %s recovers from failure, refreshes and aborts on unmount', async (Panel, method, data) => {
  vi.useFakeTimers();
  method.mockResolvedValueOnce({error: 'offline'}).mockResolvedValue({data});
  const view = render(<Panel />);
  await act(async () => {});
  expect(screen.getByRole('alert').textContent).toBe('offline');
  await act(async () => { await vi.advanceTimersByTimeAsync(3000); });
  expect(screen.queryByRole('alert')).toBeNull();
  expect(screen.queryByRole('progressbar')).toBeNull();
  expect(method).toHaveBeenCalledTimes(2);
  await act(async () => { await vi.advanceTimersByTimeAsync(60000); });
  expect(method).toHaveBeenCalledTimes(3);
  const signal = method.mock.calls[0][0] as AbortSignal;
  view.unmount();
  expect(signal.aborted).toBe(true);
  await vi.advanceTimersByTimeAsync(60000);
  expect(method).toHaveBeenCalledTimes(3);
});
