import { z } from 'zod';
import { CMD } from '../../commands';
import { findingsSchema, journalSchema } from '@/features/doctor/api/doctor.schema';
import type { MockEntry } from '../types';

export const doctorHandlers = {
  [CMD.DOCTOR_SCAN]: {
    schema: findingsSchema,
    handler: (_args, state) => state.doctorFindings as z.infer<typeof findingsSchema>,
  },
  [CMD.DOCTOR_DEEP_SCAN]: {
    schema: findingsSchema,
    handler: (_args, state) => state.doctorFindings as z.infer<typeof findingsSchema>,
  },
  [CMD.DOCTOR_CANCEL_DEEP_SCAN]: {
    mutates: true,
    handler: () => undefined,
  },
  [CMD.DOCTOR_FIX]: {
    mutates: true,
    schema: z.string(),
    handler: (args, state) => {
      const fixId = String(args.fixId ?? args.probeId ?? '');
      state.doctorFindings = state.doctorFindings.filter((f) => f.probeId !== fixId);
      state.doctorJournal.unshift({
        at: Math.floor(Date.now() / 1000),
        probeId: fixId,
        action: 'fix',
        detail: `Fixed ${fixId}`,
      });
      return `Fixed ${fixId}`;
    },
  },
  [CMD.DOCTOR_JOURNAL]: {
    schema: journalSchema,
    handler: (_args, state) => state.doctorJournal as z.infer<typeof journalSchema>,
  },
  [CMD.DOCTOR_EXPORT]: {
    schema: z.string(),
    handler: (_args, state) => JSON.stringify(state.doctorFindings, null, 2),
  },
} satisfies Record<string, MockEntry>;
