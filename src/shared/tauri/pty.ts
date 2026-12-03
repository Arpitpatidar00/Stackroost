import { Channel, invoke } from '@tauri-apps/api/core';
import { ipcVoid, isTauri } from './invoke';
import { CMD } from './commands';
import { IpcError } from './ipc-error';

/** Streamed from Rust — not zod-validated (high-frequency, and it's raw bytes). */
export type PtyEvent = { type: 'output'; data: string } | { type: 'exit' };

/** What a terminal runs — mirrors Rust's `PtyTarget`. Rust resolves the
 * program and argv; the frontend only ever names a target. */
export type PtyTarget =
  | { type: 'brew'; formula: string; kind: 'cli' | 'logs' }
  | { type: 'remoteShell'; hostId: string }
  | { type: 'remoteLogs'; hostId: string; container: string }
  | { type: 'remoteExec'; hostId: string; container: string }
  /** A command in the user's login shell, optionally inside a project folder. */
  | { type: 'workspace'; command: string; projectPath: string; injectKeychain?: boolean }
  /** A task the project's own config defines, by id — Rust resolves the steps. */
  | { type: 'projectTask'; projectPath: string; taskId: string; installFirst?: boolean };

export interface PtyOpenParams {
  id: string;
  target: PtyTarget;
  cols: number;
  rows: number;
}

/** Open a PTY. Output/exit stream in over a Channel (not the ipc() path). */
export async function openPty(
  params: PtyOpenParams,
  onEvent: (e: PtyEvent) => void,
): Promise<void> {
  if (import.meta.env.DEV && !isTauri()) {
    const { openPtyShim } = await import('./browserShims/pty');
    openPtyShim(params, onEvent);
    return;
  }
  const channel = new Channel<PtyEvent>();
  channel.onmessage = onEvent;
  try {
    await invoke(CMD.PTY_OPEN, { ...params, onEvent: channel });
  } catch (e) {
    throw IpcError.from(e);
  }
}

export const writePty = async (id: string, data: string): Promise<void> => {
  if (import.meta.env.DEV && !isTauri()) {
    const { writePtyShim } = await import('./browserShims/pty');
    writePtyShim(id, data);
    return;
  }
  return ipcVoid(CMD.PTY_WRITE, { id, data });
};

export const resizePty = async (id: string, cols: number, rows: number): Promise<void> => {
  if (import.meta.env.DEV && !isTauri()) {
    const { resizePtyShim } = await import('./browserShims/pty');
    resizePtyShim(id, cols, rows);
    return;
  }
  return ipcVoid(CMD.PTY_RESIZE, { id, cols, rows });
};

export const killPty = async (id: string): Promise<void> => {
  if (import.meta.env.DEV && !isTauri()) {
    const { killPtyShim } = await import('./browserShims/pty');
    killPtyShim(id);
    return;
  }
  return ipcVoid(CMD.PTY_KILL, { id });
};
