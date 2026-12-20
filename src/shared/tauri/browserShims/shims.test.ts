import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  clearEventsShim,
  clearNotificationsShim,
  clearPtyShim,
  clearStoresShim,
  emitShim,
  getNotificationsShim,
  killPtyShim,
  listenShim,
  loadStoreShim,
  notifyShim,
  openPtyShim,
  resizePtyShim,
  setWindowThemeShim,
  showMainWindowShim,
  writePtyShim,
} from './index';
import type { PtyEvent } from '../pty';

describe('browserShims', () => {
  afterEach(() => {
    clearEventsShim();
    clearStoresShim();
    clearNotificationsShim();
    clearPtyShim();
  });

  it('events: delivers payloads to matching listeners and stops after unlisten', () => {
    const received: unknown[] = [];
    const unlisten = listenShim('doctor://finding', (e) => received.push(e.payload));

    emitShim('doctor://finding', { id: 'f1' });
    emitShim('other://event', { id: 'ignored' });
    unlisten();
    emitShim('doctor://finding', { id: 'f2' });

    expect(received).toEqual([{ id: 'f1' }]);
  });

  it('store: persists values in memory across loadStoreShim calls', async () => {
    const store1 = loadStoreShim('settings.json');
    await store1.set('settings', { theme: 'dark' });
    await store1.save();

    const store2 = loadStoreShim('settings.json');
    expect(await store2.get('settings')).toEqual({ theme: 'dark' });
  });

  it('window: showMainWindowShim and setWindowThemeShim resolve cleanly', async () => {
    await expect(showMainWindowShim()).resolves.toBeUndefined();
    await expect(setWindowThemeShim('dark')).resolves.toBeUndefined();
    await expect(setWindowThemeShim(null)).resolves.toBeUndefined();
  });

  it('notify: records notifications and clears cleanly', () => {
    notifyShim({ title: 'Service stopped', body: 'redis stopped unexpectedly.' });
    const list = getNotificationsShim();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({
      title: 'Service stopped',
      body: 'redis stopped unexpectedly.',
    });
    clearNotificationsShim();
    expect(getNotificationsShim()).toEqual([]);
  });

  it('pty: opens, echoes writes, resizes, and emits exit on kill', async () => {
    vi.useFakeTimers();
    const events: PtyEvent[] = [];
    openPtyShim(
      { id: 'pty-1', target: { type: 'brew', formula: 'redis', kind: 'logs' }, cols: 80, rows: 24 },
      (e) => events.push(e),
    );
    vi.advanceTimersByTime(20);
    writePtyShim('pty-1', 'echo hi\r');
    resizePtyShim('pty-1', 100, 40);
    killPtyShim('pty-1');
    vi.useRealTimers();

    expect(events[0]?.type).toBe('output');
    expect(events[1]).toEqual({ type: 'output', data: 'echo hi\r' });
    expect(events[2]).toEqual({ type: 'exit' });
  });
});
