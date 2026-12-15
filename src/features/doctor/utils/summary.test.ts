import { test, expect } from 'vitest';
import type { DoctorFinding } from '@/features/doctor/api/doctor.schema';
import { summarize } from './summary';

const f = (severity: DoctorFinding['severity'], tag: DoctorFinding['tag']) =>
  ({ severity, tag }) as DoctorFinding;

test('all green → healthy', () => {
  expect(summarize([f('green', 'info'), f('green', 'speed')])).toMatchObject({
    title: 'Your Mac looks healthy',
    tone: 'ok',
  });
});

test('only speed-tagged findings are said to make it faster', () => {
  const s = summarize([f('yellow', 'speed'), f('yellow', 'storage'), f('green', 'info')]);
  expect(s.title).toBe('2 things worth a look');
  expect(s.detail).toMatch(/^1 would make your Mac faster/);
  expect(s.tone).toBe('warn');
});

test('storage findings never claim speed', () => {
  const s = summarize([f('red', 'storage')]);
  expect(s.detail).toMatch(/None of them slow your Mac down/);
  expect(s.tone).toBe('danger');
});
