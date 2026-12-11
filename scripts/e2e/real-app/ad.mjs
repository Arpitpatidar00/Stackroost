// Thin client for the agent-desktop CLI (https://github.com/vercel-labs/agent-desktop).
// argv only — never a shell string. Every command prints one JSON envelope.
import { execFileSync } from 'node:child_process';

export class AdError extends Error {
  constructor(command, error) {
    super(`agent-desktop ${command}: ${error?.code ?? 'ERROR'} — ${error?.message ?? 'unknown'}`);
    this.code = error?.code;
  }
}

/** Run one agent-desktop command and return its `data`, or throw AdError. */
export function ad(args) {
  let out;
  try {
    out = execFileSync('agent-desktop', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  } catch (e) {
    // Non-zero exit still prints the JSON envelope on stdout.
    out = e.stdout;
    if (!out) throw new Error(`agent-desktop ${args[0]} failed: ${e.message}`);
  }
  const env = JSON.parse(out);
  if (!env.ok) throw new AdError(args[0], env.error);
  return env.data;
}

/** Depth-first list of every node in a snapshot tree. */
export function nodes(tree) {
  const all = [];
  const walk = (n) => {
    if (!n) return;
    all.push(n);
    (n.children ?? []).forEach(walk);
  };
  walk(tree);
  return all;
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Poll `fn` until it returns a truthy value; rethrows the last error on timeout. */
export async function waitFor(fn, { timeout = 10_000, interval = 400, what = 'condition' } = {}) {
  const deadline = Date.now() + timeout;
  let last;
  while (Date.now() < deadline) {
    try {
      const v = await fn();
      if (v) return v;
    } catch (e) {
      last = e;
    }
    await sleep(interval);
  }
  throw new Error(
    `timed out after ${timeout}ms waiting for ${what}${last ? ` (${last.message})` : ''}`,
  );
}
