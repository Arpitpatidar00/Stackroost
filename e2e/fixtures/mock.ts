import type { Page } from '@playwright/test';
import type { CmdName } from '@/shared/tauri/commands';
import type { SrMockControl } from '@/shared/tauri/mock/control';
import type {
  MockCallRecord,
  MockErrorSpec,
  MockState,
  ScenarioName,
} from '@/shared/tauri/mock/types';

const MOCK_KEY = '__SR_MOCK__';
const SCENARIO_KEY = '__SR_MOCK_SCENARIO__';

export class MockClient {
  private readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  /** Set the initial scenario before app scripts run (on next navigation). */
  async initScenario(scenario: ScenarioName): Promise<void> {
    await this.page.addInitScript(
      ({ key, val }) => {
        (window as unknown as Record<string, unknown>)[key] = val;
      },
      { key: SCENARIO_KEY, val: scenario },
    );
  }

  private async waitForMock(): Promise<void> {
    await this.page.waitForFunction(
      (key) => Boolean((window as unknown as Record<string, unknown>)[key]),
      MOCK_KEY,
    );
  }

  async reset(scenario: ScenarioName = 'default'): Promise<void> {
    await this.initScenario(scenario);
    const hasMock = await this.page
      .evaluate((key) => Boolean((window as unknown as Record<string, unknown>)[key]), MOCK_KEY)
      .catch(() => false);
    if (hasMock) {
      await this.page.evaluate(
        ({ key, sc }) => {
          const ctrl = (window as unknown as Record<string, SrMockControl>)[key];
          ctrl.reset(sc);
        },
        { key: MOCK_KEY, sc: scenario },
      );
    }
  }

  async failNext(cmd: CmdName, err: MockErrorSpec, times = 1): Promise<void> {
    await this.waitForMock();
    await this.page.evaluate(
      ({ key, c, e, t }) => {
        const ctrl = (window as unknown as Record<string, SrMockControl>)[key];
        ctrl.failNext(c, e, t);
      },
      { key: MOCK_KEY, c: cmd, e: err, t: times },
    );
  }

  async delay(cmd: CmdName | '*', ms: number): Promise<void> {
    await this.waitForMock();
    await this.page.evaluate(
      ({ key, c, d }) => {
        const ctrl = (window as unknown as Record<string, SrMockControl>)[key];
        ctrl.delay(c, d);
      },
      { key: MOCK_KEY, c: cmd, d: ms },
    );
  }

  async set<K extends keyof MockState>(key: K, value: MockState[K]): Promise<void> {
    await this.waitForMock();
    await this.page.evaluate(
      ({ mockKey, k, v }) => {
        const ctrl = (window as unknown as Record<string, SrMockControl>)[mockKey];
        (ctrl.set as (key: string, val: unknown) => void)(k, v);
      },
      { mockKey: MOCK_KEY, k: key, v: value },
    );
  }

  async calls(cmd?: CmdName): Promise<MockCallRecord[]> {
    await this.waitForMock();
    return this.page.evaluate(
      ({ key, c }) => {
        const ctrl = (window as unknown as Record<string, SrMockControl>)[key];
        return ctrl.calls(c);
      },
      { key: MOCK_KEY, c: cmd },
    );
  }

  async emit(event: string, payload: unknown): Promise<void> {
    await this.waitForMock();
    await this.page.evaluate(
      ({ key, ev, p }) => {
        const ctrl = (window as unknown as Record<string, SrMockControl>)[key];
        ctrl.emit(ev, p);
      },
      { key: MOCK_KEY, ev: event, p: payload },
    );
  }

  async notifications(): Promise<unknown[]> {
    await this.waitForMock();
    return this.page.evaluate((key) => {
      const ctrl = (window as unknown as Record<string, SrMockControl>)[key];
      return ctrl.notifications();
    }, MOCK_KEY);
  }
}
