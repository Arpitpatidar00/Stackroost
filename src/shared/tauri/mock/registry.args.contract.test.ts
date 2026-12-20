import { describe, expect, it } from 'vitest';
import { CMD } from '../commands';

// A mock handler that reads an argument the Rust command never receives is
// silently a no-op in E2E: the UI "succeeds", nothing changes, and a test that
// asserts on the result passes for the wrong reason (docker_container_action
// read `args.id` while the UI and Rust both use `name`). This pins every
// `args.<field>` a mock handler reads to the real `#[tauri::command]` params.

const rustSources = import.meta.glob('/src-tauri/src/**/*.rs', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

const domainSources = import.meta.glob('./domains/*.ts', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

const camel = (s: string) => s.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());

/** command name → camelCase params as the frontend must send them. */
function rustCommandParams(): Map<string, string[]> {
  const out = new Map<string, string[]>();
  const re =
    /#\[tauri::command[^\]]*\]\s*(?:#\[[^\]]*\]\s*)*pub (?:async )?fn ([a-z0-9_]+)\s*(?:<[^>]*>)?\(([^)]*)\)/g;
  for (const src of Object.values(rustSources)) {
    for (const m of src.matchAll(re)) {
      const params = m[2]
        .split(',')
        .map((p) => p.trim().split(':')[0].trim().replace(/^mut /, ''))
        .filter((p) => /^[a-z][a-z0-9_]*$/.test(p));
      out.set(m[1], params.map(camel));
    }
  }
  return out;
}

/** CMD key → the `args.<field>` names its mock handler reads. */
function mockArgReads(): [string, string, string[]][] {
  const rows: [string, string, string[]][] = [];
  for (const [path, src] of Object.entries(domainSources)) {
    const file = path.split('/').pop() ?? path;
    const blocks = src.split(/\n {2}\[CMD\./).slice(1);
    for (const block of blocks) {
      const key = /^([A-Z0-9_]+)\]/.exec(block)?.[1];
      if (!key) continue;
      const reads = [...new Set([...block.matchAll(/\bargs\.([a-zA-Z0-9_]+)/g)].map((m) => m[1]))];
      if (reads.length) rows.push([file, key, reads]);
    }
  }
  return rows;
}

describe('mock handler args match the Rust command signatures', () => {
  const rust = rustCommandParams();
  const cmds = CMD as Record<string, string>;

  it('parses the Rust command surface', () => {
    expect(rust.size).toBeGreaterThan(200);
  });

  it.each(mockArgReads())('%s › %s reads only real params', (_file, key, reads) => {
    const cmd = cmds[key];
    expect(cmd, `CMD.${key} does not exist`).toBeDefined();
    const params = rust.get(cmd);
    expect(params, `no #[tauri::command] fn ${cmd} found in src-tauri/src`).toBeDefined();
    expect(reads.filter((r) => !params!.includes(r))).toEqual([]);
  });
});
