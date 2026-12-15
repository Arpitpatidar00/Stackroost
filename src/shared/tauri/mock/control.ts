import type { CmdName } from '../commands';
import { emitShim } from '../browserShims/events';
import { getNotificationsShim, type RecordedNotification } from '../browserShims/notify';
import {
  getMockCalls,
  queueFailNext,
  resetMockState,
  setMockDelay,
  setMockStateKey,
} from './state';
import type { MockCallRecord, MockErrorSpec, MockState, ScenarioName } from './types';

export interface SrMockControl {
  reset: (scenario?: ScenarioName) => void;
  failNext: (cmd: CmdName, err: MockErrorSpec, times?: number) => void;
  delay: (cmd: CmdName | '*', ms: number) => void;
  set: <K extends keyof MockState>(key: K, value: MockState[K]) => void;
  calls: (cmd?: CmdName) => MockCallRecord[];
  emit: (event: string, payload: unknown) => void;
  notifications: () => RecordedNotification[];
}

export const mockControl: SrMockControl = {
  reset: resetMockState,
  failNext: queueFailNext,
  delay: setMockDelay,
  set: setMockStateKey,
  calls: getMockCalls,
  emit: emitShim,
  notifications: getNotificationsShim,
};

export function attachMockControl(): void {
  if (import.meta.env.DEV && typeof window !== 'undefined') {
    const win = window as unknown as Record<string, unknown>;
    const mockKey = '__SR_MOCK__';
    const existing = (win[mockKey] ?? {}) as Record<string, unknown>;
    win[mockKey] = Object.assign(existing, mockControl);
  }
}
