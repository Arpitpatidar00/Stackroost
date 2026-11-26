import type { PtyEvent, PtyOpenParams } from '../pty';

const sessions = new Map<string, (e: PtyEvent) => void>();

/** Open a fake echo-back PTY in DEV browser mode. */
export function openPtyShim(params: PtyOpenParams, onEvent: (e: PtyEvent) => void): void {
  sessions.set(params.id, onEvent);
  setTimeout(() => {
    const handler = sessions.get(params.id);
    if (!handler) return;
    handler({
      type: 'output',
      data: `\x1b[36mStackroost Developer Console [Web Preview]\x1b[0m\r\nSession target: ${params.target.type}\r\n$ `,
    });
  }, 10);
}

/** Echo written input back to the PTY output stream. */
export function writePtyShim(id: string, data: string): void {
  const handler = sessions.get(id);
  if (!handler) return;
  handler({ type: 'output', data });
}

/** No-op resize in DEV browser mode. */
export function resizePtyShim(_id: string, _cols: number, _rows: number): void {
  // No-op
}

/** Close a fake PTY session and emit `exit`. */
export function killPtyShim(id: string): void {
  const handler = sessions.get(id);
  sessions.delete(id);
  handler?.({ type: 'exit' });
}

/** Clear all active fake PTY sessions (for unit tests). */
export function clearPtyShim(): void {
  sessions.clear();
}
