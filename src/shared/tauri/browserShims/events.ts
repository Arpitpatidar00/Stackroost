type ShimEvent<T = unknown> = { event: string; payload: T };
type ShimHandler<T = unknown> = (event: ShimEvent<T>) => void;

const listeners = new Map<string, Set<ShimHandler>>();

/** Subscribe to an in-memory event in DEV browser mode. */
export function listenShim<T>(event: string, handler: ShimHandler<T>): () => void {
  let set = listeners.get(event);
  if (!set) {
    set = new Set();
    listeners.set(event, set);
  }
  const wrapped = handler as ShimHandler;
  set.add(wrapped);
  return () => {
    set?.delete(wrapped);
    if (set?.size === 0) listeners.delete(event);
  };
}

/** Emit an event to all registered listeners for `event`. */
export function emitShim(event: string, payload: unknown): void {
  const set = listeners.get(event);
  if (!set) return;
  for (const handler of [...set]) {
    handler({ event, payload });
  }
}

/** Reset all event listeners (for unit tests). */
export function clearEventsShim(): void {
  listeners.clear();
}

if (import.meta.env.DEV && typeof window !== 'undefined') {
  const win = window as unknown as Record<string, unknown>;
  const mockKey = '__SR_MOCK__';
  const host = (win[mockKey] ??= {}) as Record<string, unknown>;
  host.emit ??= emitShim;
}
