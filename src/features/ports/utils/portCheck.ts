import type { PortDto } from '@/features/ports/api/ports.schema';

export type PortCheck =
  | { kind: 'invalid' }
  | { kind: 'free'; port: number }
  | { kind: 'taken'; port: number; by: PortDto; suggestion: number | null };

const MAX_PORT = 65535;

/** Answers "is this port free?" from the list already on screen — no extra
 * reads. A taken port comes with the next free one above it. */
export function checkPort(ports: PortDto[], raw: string): PortCheck {
  const port = Number(raw.trim());
  if (!Number.isInteger(port) || port < 1 || port > MAX_PORT) return { kind: 'invalid' };
  const used = new Map(ports.map((p) => [p.port, p]));
  const by = used.get(port);
  if (!by) return { kind: 'free', port };
  let next = port + 1;
  while (next <= MAX_PORT && used.has(next)) next++;
  return { kind: 'taken', port, by, suggestion: next <= MAX_PORT ? next : null };
}
