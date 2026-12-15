import { z } from 'zod';
import { CMD } from '../../commands';
import { portsSchema } from '@/features/ports/api/ports.schema';
import type { MockEntry } from '../types';

export const portsHandlers = {
  [CMD.LIST_PORTS]: {
    schema: portsSchema,
    handler: (_args, state) => state.ports as z.infer<typeof portsSchema>,
  },
  [CMD.KILL_PROCESS]: {
    mutates: true,
    handler: (args, state) => {
      const pid = Number(args.pid);
      state.ports = state.ports.filter((p) => p.pid !== pid);
    },
  },
  [CMD.PROBE_PORT_HTTP]: {
    schema: z.object({ status: z.number(), title: z.string().nullable() }),
    handler: () => ({ status: 200, title: 'Stackroost API Server' }),
  },
} satisfies Record<string, MockEntry>;
