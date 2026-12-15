import { createDefaultState } from './default';
import type { MockState } from '../types';

export function createLargeState(): MockState {
  const base = createDefaultState();
  const packages = Array.from({ length: 5000 }, (_, i) => ({
    name: `pkg-${String(i).padStart(4, '0')}`,
    version: `1.${i % 20}.${i % 10}`,
    kind: i % 5 === 0 ? 'cask' : 'formula',
    outdated: i % 10 === 0,
    latestVersion: i % 10 === 0 ? `2.0.${i % 10}` : null,
    pinned: i % 25 === 0,
  }));

  const ports = Array.from({ length: 2000 }, (_, i) => ({
    pid: 10000 + i,
    command: i % 3 === 0 ? 'node' : i % 3 === 1 ? 'python3' : 'postgres',
    user: 'developer',
    port: 3000 + i,
    proto: 'TCP',
    cpu: Number(((i % 50) * 0.1).toFixed(1)),
    memoryBytes: 1048576 * ((i % 64) + 1),
    detached: false,
    project: `proj-${i % 10}`,
  }));

  const nowSec = Math.floor(Date.now() / 1000);
  const claudeSessions = Array.from({ length: 10000 }, (_, i) => ({
    file: `session-${String(i).padStart(5, '0')}.json`,
    epoch: nowSec - i * 60,
    title: `Session #${i}: Automated task ${i % 100}`,
  }));

  return {
    ...base,
    scenario: 'large',
    packages,
    ports,
    claudeSessions,
  };
}
