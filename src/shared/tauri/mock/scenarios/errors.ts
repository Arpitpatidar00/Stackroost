import { createDefaultState } from './default';
import type { MockState } from '../types';

export function createErrorsState(): MockState {
  const base = createDefaultState();
  return {
    ...base,
    scenario: 'errors',
    errorMode: true,
  };
}
