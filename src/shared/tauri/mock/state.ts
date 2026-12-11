import type { CmdName } from '../commands';
import { clearNotificationsShim } from '../browserShims/notify';
import type { MockCallRecord, MockErrorSpec, MockState, ScenarioName } from './types';

let scenarioBuilder: ((name: ScenarioName) => MockState) | null = null;
let currentState: MockState | null = null;
const failQueue = new Map<string, { err: MockErrorSpec; remaining: number }>();
const delays = new Map<string, number>();
const callsLog: MockCallRecord[] = [];

export function registerScenarioBuilder(fn: (name: ScenarioName) => MockState): void {
  scenarioBuilder = fn;
}

function getInitialScenario(): ScenarioName {
  if (typeof window !== 'undefined') {
    const win = window as unknown as Record<string, unknown>;
    const init = win['__SR_MOCK_SCENARIO__'];
    if (
      init === 'default' ||
      init === 'empty' ||
      init === 'errors' ||
      init === 'locked' ||
      init === 'large' ||
      init === 'outdated'
    ) {
      return init;
    }
  }
  return 'default';
}

export function getMockState(): MockState {
  if (!currentState) {
    if (!scenarioBuilder) {
      throw new Error('Mock scenario builder not registered');
    }
    currentState = scenarioBuilder(getInitialScenario());
  }
  return currentState;
}

export function resetMockState(scenario: ScenarioName = 'default'): void {
  if (!scenarioBuilder) {
    throw new Error('Mock scenario builder not registered');
  }
  currentState = scenarioBuilder(scenario);
  failQueue.clear();
  delays.clear();
  callsLog.length = 0;
  clearNotificationsShim();
}

export function setMockStateKey<K extends keyof MockState>(key: K, value: MockState[K]): void {
  const state = getMockState();
  state[key] = value;
}

export function queueFailNext(cmd: CmdName, err: MockErrorSpec, times = 1): void {
  failQueue.set(cmd, { err, remaining: times });
}

export function consumeFailNext(cmd: string): MockErrorSpec | null {
  const item = failQueue.get(cmd);
  if (!item || item.remaining <= 0) return null;
  item.remaining -= 1;
  if (item.remaining <= 0) failQueue.delete(cmd);
  return item.err;
}

export function setMockDelay(cmd: CmdName | '*', ms: number): void {
  if (ms <= 0) delays.delete(cmd);
  else delays.set(cmd, ms);
}

export function getMockDelay(cmd: string): number {
  return delays.get(cmd) ?? delays.get('*') ?? 0;
}

export function recordMockCall(cmd: string, args: unknown): void {
  callsLog.push({ cmd, args: args ?? {}, at: Date.now() });
}

export function getMockCalls(cmd?: CmdName): MockCallRecord[] {
  if (!cmd) return [...callsLog];
  return callsLog.filter((c) => c.cmd === cmd);
}
