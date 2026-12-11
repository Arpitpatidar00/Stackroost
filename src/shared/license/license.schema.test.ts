import { expect, test } from 'vitest';
import { licensedModules } from '@/shared/modules/selectors';
import { licenseStatusSchema } from './license.schema';

const status = {
  enforced: true,
  activated: true,
  plan: 'pro',
  modules: ['ports'],
  features: [],
  expiresAt: 1,
};

test('parses the Rust DTO, including the locked state', () => {
  expect(licenseStatusSchema.parse(status).plan).toBe('pro');
  expect(licenseStatusSchema.parse({ ...status, plan: null, expiresAt: null }).plan).toBeNull();
});

test('the plan limits the chosen modules; dev builds and unknown state behave as documented', () => {
  expect(licensedModules(['ports', 'remote'], status)).toEqual(['ports']);
  expect(licensedModules(['ports'], { ...status, modules: [] })).toEqual([]);
  expect(licensedModules(['ports', 'remote'], { ...status, enforced: false })).toEqual([
    'ports',
    'remote',
  ]);
  expect(licensedModules(['ports'], undefined)).toEqual([]);
});
