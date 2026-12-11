import { test, expect } from 'vitest';
import { checkPort } from './portCheck';

const p = (port: number, command = 'node') => ({
  pid: port,
  command,
  user: 'me',
  port,
  proto: 'TCP',
  cpu: null,
  memoryBytes: null,
  detached: false,
  project: null,
});

test('rejects anything that is not a port number', () => {
  for (const raw of ['', 'abc', '0', '70000', '30.5', '-1']) {
    expect(checkPort([], raw)).toEqual({ kind: 'invalid' });
  }
});

test('a port nobody listens on is free', () => {
  expect(checkPort([p(5432)], ' 3000 ')).toEqual({ kind: 'free', port: 3000 });
});

test('a taken port names who has it and suggests the next free one', () => {
  const res = checkPort([p(3000, 'node'), p(3001, 'vite'), p(5432, 'postgres')], '3000');
  expect(res).toMatchObject({
    kind: 'taken',
    port: 3000,
    by: { command: 'node' },
    suggestion: 3002,
  });
});

test('no suggestion when everything above is taken', () => {
  expect(checkPort([p(65535)], '65535')).toMatchObject({ kind: 'taken', suggestion: null });
});
