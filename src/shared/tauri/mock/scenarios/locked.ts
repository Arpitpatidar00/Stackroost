import { createDefaultState } from './default';
import type { MockState } from '../types';

export function createLockedState(): MockState {
  const base = createDefaultState();
  return {
    ...base,
    scenario: 'locked',
    license: {
      enforced: true,
      activated: true,
      plan: 'starter',
      modules: ['services', 'ports'],
      features: [],
      expiresAt: null,
    },
  };
}
