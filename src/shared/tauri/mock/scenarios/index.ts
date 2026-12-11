import { registerScenarioBuilder } from '../state';
import type { MockState, ScenarioName } from '../types';
import { createDefaultState } from './default';
import { createEmptyState } from './empty';
import { createErrorsState } from './errors';
import { createLargeState } from './large';
import { createLockedState } from './locked';
import { createOutdatedState } from './outdated';

export function buildScenario(name: ScenarioName): MockState {
  switch (name) {
    case 'empty':
      return createEmptyState();
    case 'errors':
      return createErrorsState();
    case 'locked':
      return createLockedState();
    case 'large':
      return createLargeState();
    case 'outdated':
      return createOutdatedState();
    case 'default':
    default:
      return createDefaultState();
  }
}

registerScenarioBuilder(buildScenario);
