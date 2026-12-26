/** Yielding changes latency only. The same generator supplies CLI and UI output. */
export function drain<T>(work: Generator<void, T>): T {
  let step = work.next();
  while (!step.done) step = work.next();
  return step.value;
}

export async function cooperatively<T>(
  work: Generator<void, T>,
  signal: AbortSignal,
  yieldTask: () => Promise<void> = () => new Promise((resolve) => setTimeout(resolve, 0)),
): Promise<T> {
  let since = performance.now();
  for (;;) {
    if (signal.aborted) throw new Error('Search cancelled.');
    const step = work.next();
    if (step.done) return step.value;
    if (performance.now() - since >= 13) {
      await yieldTask();
      since = performance.now();
    }
  }
}
