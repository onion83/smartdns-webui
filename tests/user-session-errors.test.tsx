import * as React from 'react';
import { afterEach, expect, test, vi } from 'vitest';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
const auth = vi.hoisted(() => ({getUser: vi.fn()}));
vi.mock('@/lib/auth/client', () => ({authClient: auth}));
vi.mock('@/lib/default-logger', () => ({logger: {error: vi.fn()}}));
import { UserProvider, UserContext, type UserContextValue } from '@/contexts/user-context';
import { AuthorError } from '@/lib/backend/server';
afterEach(cleanup);

test('network errors keep the session; authentication errors recheck it', async () => {
  auth.getUser.mockResolvedValue({data: {id: 'user', sideNavVisibility: new Map()}});
  let context: UserContextValue;
  function Probe(): React.JSX.Element {
    context = React.useContext(UserContext)!;
    return <span>{context.user?.id ?? 'signed-out'}:{context.error ?? 'ok'}</span>;
  }
  render(<UserProvider><Probe /></UserProvider>);
  await screen.findByText('user:ok');
  await act(async () => { await context!.checkSessionError!(new TypeError('Failed to fetch')); });
  expect(screen.getByText('user:ok')).toBeTruthy();
  expect(auth.getUser).toHaveBeenCalledTimes(1);
  auth.getUser.mockResolvedValue({data: null});
  await act(async () => { await context!.checkSessionError!(new AuthorError('expired')); });
  await waitFor(() => expect(screen.getByText('signed-out:ok')).toBeTruthy());
  expect(auth.getUser).toHaveBeenCalledTimes(2);
});
