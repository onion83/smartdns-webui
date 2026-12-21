import type { Mertrics } from './backend/server';

const NUMERIC_FIELDS = ['total_query_count', 'block_query_count', 'qps', 'cache_hit_rate', 'cache_number', 'cache_memory_size', 'avg_query_time'];

/** Each subscription owns its sockets and timers, including delayed close events. */
export function subscribeMetrics(onData: (data: Mertrics) => void, onDisconnect: () => void): () => void {
  let disposed = false;
  let socket: WebSocket | null = null;
  let retry: ReturnType<typeof setTimeout> | undefined;
  const schedule = (): void => {
    if (disposed || retry !== undefined) return;
    onDisconnect();
    retry = setTimeout(() => { retry = undefined; connect(); }, 3000);
  };
  const connect = (): void => {
    if (disposed) return;
    let active: WebSocket;
    try {
      const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws';
      active = new WebSocket(`${protocol}://${window.location.host}/api/stats/metrics`);
    } catch {
      schedule();
      return;
    }
    socket = active;
    active.onmessage = (event: MessageEvent) => {
      if (disposed || socket !== active) return;
      try {
        const data: unknown = JSON.parse(event.data as string);
        if (!data || typeof data !== 'object') return;
        const fields = data as Record<string, unknown>;
        if (!NUMERIC_FIELDS.every((key) => typeof fields[key] === 'number' && Number.isFinite(fields[key]))) return;
        onData({ ...fields, is_metrics_suspended: fields.is_metrics_suspended === true } as Mertrics);
      } catch {
        // Ignore malformed frames without replacing the last valid measurements.
      }
    };
    active.onclose = () => {
      if (disposed || socket !== active) return;
      socket = null;
      schedule();
    };
  };
  connect();
  return () => {
    disposed = true;
    clearTimeout(retry);
    if (socket) {
      socket.onmessage = null;
      socket.onclose = null;
      socket.close();
      socket = null;
    }
  };
}
