import { afterEach, expect, test, vi } from 'vitest';
import { startPolling } from '../src/lib/polling';

afterEach(() => vi.useRealTimers());

test('a five minute outage has one bounded retry chain', async () => {
  vi.useFakeTimers();
  const request = vi.fn(async () => false);
  const stop = startPolling(request);
  await vi.advanceTimersByTimeAsync(300000);
  expect(request.mock.calls.length).toBeLessThanOrEqual(10);
  stop();
  const count = request.mock.calls.length;
  await vi.advanceTimersByTimeAsync(300000);
  expect(request).toHaveBeenCalledTimes(count);
});

test('a slow request cannot overlap another poll and disposal aborts it', async () => {
  vi.useFakeTimers();
  let current: AbortSignal | undefined;
  const request = vi.fn((signal: AbortSignal) => {
    current = signal;
    return new Promise<boolean>((resolve) => signal.addEventListener('abort', () => resolve(false)));
  });
  const stop = startPolling(request);
  await vi.advanceTimersByTimeAsync(600000);
  expect(request).toHaveBeenCalledTimes(1);
  stop();
  expect(current?.aborted).toBe(true);
  await vi.advanceTimersByTimeAsync(600000);
  expect(request).toHaveBeenCalledTimes(1);
});

test('success resets the retry backoff and waits for the regular interval', async () => {
  vi.useFakeTimers();
  const request = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(false).mockResolvedValue(true);
  const stop = startPolling(request);
  await vi.advanceTimersByTimeAsync(9000);
  expect(request).toHaveBeenCalledTimes(3);
  await vi.advanceTimersByTimeAsync(59999);
  expect(request).toHaveBeenCalledTimes(3);
  await vi.advanceTimersByTimeAsync(1);
  expect(request).toHaveBeenCalledTimes(4);
  stop();
});

test('a thrown request uses the same retry policy', async () => {
  vi.useFakeTimers();
  const request = vi.fn().mockRejectedValue(new Error('offline'));
  const stop = startPolling(request);
  await vi.advanceTimersByTimeAsync(3000);
  expect(request).toHaveBeenCalledTimes(2);
  stop();
});
