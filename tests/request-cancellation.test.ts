import { afterEach, expect, test, vi } from 'vitest';
import { smartdnsServer } from '../src/lib/backend/server';

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

function stalledFetch(): void {
  vi.stubGlobal('fetch', vi.fn((_url: string, options: RequestInit) => new Promise((_resolve, reject) => {
    options.signal?.addEventListener('abort', () => reject(options.signal?.reason), {once: true});
  })));
}

test('a stalled API request times out and clears its timer', async () => {
  vi.useFakeTimers();
  stalledFetch();
  const pending = smartdnsServer.GetDailyQueryCount();
  await vi.advanceTimersByTimeAsync(45000);
  expect((await pending).error).toMatchObject({ name: 'TimeoutError' });
  expect(vi.getTimerCount()).toBe(0);
});

test('disposing a caller aborts the actual fetch and cancels the timeout', async () => {
  vi.useFakeTimers();
  stalledFetch();
  const caller = new AbortController();
  const pending = smartdnsServer.GetHourlyQueryCount(48, caller.signal);
  caller.abort();
  expect((await pending).error).toMatchObject({ name: 'AbortError' });
  expect(vi.getTimerCount()).toBe(0);
});

test('successful requests leave no timeout behind', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('fetch', vi.fn(async () => ({ok: true, status: 200, json: async () => ({daily_query_count: []})})));
  expect((await smartdnsServer.GetDailyQueryCount()).error).toBeUndefined();
  expect(vi.getTimerCount()).toBe(0);
});

for (const allowEmpty of [false, true]) {
  test(`Geosite save sends explicit empty-set consent: ${allowEmpty}`, async () => {
    const fetch = vi.fn(async () => ({ok: true, status: 200, json: async () => ({})}));
    vi.stubGlobal('fetch', fetch);
    await smartdnsServer.SaveGeositeFile('local/tag', '', allowEmpty);
    expect(fetch.mock.calls).toHaveLength(1);
    const [url, options] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain('tag=local%2Ftag');
    expect(JSON.parse(options.body as string)).toEqual({content: '', allow_empty: allowEmpty});
  });
}
