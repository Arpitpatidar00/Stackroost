import { createDefaultState } from './default';
import type { MockState } from '../types';

/** This build is below the backend's minimum: the app shows only the update screen. */
export function createOutdatedState(): MockState {
  const base = createDefaultState();
  return {
    ...base,
    scenario: 'outdated',
    versionPolicy: {
      currentVersion: '0.2.0',
      minimumVersion: '0.3.0',
      latestVersion: '0.3.1',
      message: null,
      updateRequired: true,
      source: 'live',
      fetchedAt: 1_765_000_000,
    },
  };
}
