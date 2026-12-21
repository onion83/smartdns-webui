import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { subscribeMetrics } from '../src/lib/metrics-stream';

class Socket {
  static instances: Socket[] = [];
  onmessage: ((event: MessageEvent) => void) | null = null;
  onclose: (() => void) | null = null;
  close = vi.fn();
  constructor(public url: string) { Socket.instances.push(this); }
}
const frame = {total_query_count: 1, block_query_count: 0, qps: 3, cache_hit_rate: 50, cache_number: 1, cache_memory_size: 20, avg_query_time: 2, is_metrics_suspended: false};
beforeEach(() => { vi.useFakeTimers(); Socket.instances = []; vi.stubGlobal('WebSocket', Socket); });
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

test('an old close event cannot schedule reconnects after cleanup or affect a new subscription', async () => {
  const stopOld = subscribeMetrics(vi.fn(), vi.fn());
  const oldClose = Socket.instances[0].onclose!;
  stopOld();
  const stopNew = subscribeMetrics(vi.fn(), vi.fn());
  oldClose();
  await vi.advanceTimersByTimeAsync(6000);
  expect(Socket.instances).toHaveLength(2);
  stopNew();
  expect(vi.getTimerCount()).toBe(0);
});

test('a current connection closes once and reconnects once, even with duplicate close events', async () => {
  const disconnected = vi.fn();
  const stop = subscribeMetrics(vi.fn(), disconnected);
  const close = Socket.instances[0].onclose!;
  close(); close();
  expect(disconnected).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(3000);
  expect(Socket.instances).toHaveLength(2);
  stop();
  expect(Socket.instances[1].close).toHaveBeenCalledTimes(1);
  expect(vi.getTimerCount()).toBe(0);
});

test('invalid frames are ignored and stale frames cannot overwrite live data', () => {
  const data = vi.fn();
  const stop = subscribeMetrics(data, vi.fn());
  const receive = Socket.instances[0].onmessage!;
  for (const raw of ['null', '{}', 'bad-json', JSON.stringify({...frame, qps: 'invalid'})]) receive({data: raw} as MessageEvent);
  expect(data).not.toHaveBeenCalled();
  receive({data: JSON.stringify(frame)} as MessageEvent);
  expect(data).toHaveBeenCalledWith(frame);
  stop();
  receive({data: JSON.stringify({...frame, qps: 900})} as MessageEvent);
  expect(data).toHaveBeenCalledTimes(1);
});

test('a pending reconnect is cancelled on unmount', async () => {
  const stop = subscribeMetrics(vi.fn(), vi.fn());
  Socket.instances[0].onclose!();
  stop();
  await vi.advanceTimersByTimeAsync(3000);
  expect(Socket.instances).toHaveLength(1);
});
