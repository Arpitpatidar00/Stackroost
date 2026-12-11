import type { CmdName } from '../commands';
import { IpcError } from '../ipc-error';
import { attachMockControl } from './control';
import { REGISTRY } from './registry';
import './scenarios';
import { consumeFailNext, getMockDelay, getMockState, recordMockCall } from './state';

attachMockControl();

async function dispatchMock(cmd: string, args?: Record<string, unknown>): Promise<unknown> {
  recordMockCall(cmd, args);

  const delayMs = getMockDelay(cmd);
  if (delayMs > 0) {
    await new Promise((resolve) => setTimeout(resolve, delayMs));
  }

  const queuedErr = consumeFailNext(cmd);
  if (queuedErr) {
    throw new IpcError(queuedErr.kind, queuedErr.message, queuedErr.detail);
  }

  const entry = REGISTRY[cmd as CmdName];
  if (!entry) {
    throw new IpcError('unknown', `unmocked: ${cmd}`);
  }

  const state = getMockState();
  if (state.errorMode && !entry.bootstrap && !entry.mutates) {
    throw new IpcError('io', `Simulated error for ${cmd}`);
  }

  return entry.handler(args ?? {}, state);
}

export async function mockInvoke(cmd: string, args?: Record<string, unknown>): Promise<unknown> {
  return dispatchMock(cmd, args);
}

export async function mockInvokeVoid(cmd: string, args?: Record<string, unknown>): Promise<void> {
  await dispatchMock(cmd, args);
}
