export interface RecordedNotification {
  title: string;
  body?: string;
  at: number;
}

const recorded: RecordedNotification[] = [];

/** Record a notification in DEV browser mode instead of calling native OS notifications. */
export function notifyShim(opts: { title: string; body?: string }): void {
  recorded.push({ title: opts.title, body: opts.body, at: Date.now() });
}

/** Return all recorded notifications. */
export function getNotificationsShim(): RecordedNotification[] {
  return [...recorded];
}

/** Clear recorded notifications (for unit tests and mock reset). */
export function clearNotificationsShim(): void {
  recorded.length = 0;
}

if (import.meta.env.DEV && typeof window !== 'undefined') {
  const win = window as unknown as Record<string, unknown>;
  const mockKey = '__SR_MOCK__';
  const host = (win[mockKey] ??= {}) as Record<string, unknown>;
  host.notifications ??= getNotificationsShim;
}
