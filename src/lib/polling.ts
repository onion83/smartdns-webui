/** One request at a time; errors back off and disposal cancels pending work. */
export function startPolling(
  request: (signal: AbortSignal) => Promise<boolean>,
  interval = 60000,
  retry = 3000,
): () => void {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let failures = 0;
  const run = async (): Promise<void> => {
    let ok = false;
    try {
      ok = await request(controller.signal);
    } catch {
      // A thrown request has the same bounded retry policy as a failed response.
    }
    if (controller.signal.aborted) return;
    failures = ok ? 0 : failures + 1;
    const delay = ok ? interval : Math.min(interval, retry * 2 ** Math.min(failures - 1, 10));
    timer = setTimeout(() => { void run(); }, delay);
  };
  void run();
  return () => {
    controller.abort();
    clearTimeout(timer);
  };
}
