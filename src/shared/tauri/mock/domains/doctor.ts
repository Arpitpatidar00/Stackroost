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
      // Rust: doctor_fix(fix_id) — a Finding's `fix` field names the fix it offers.
      const fixId = String(args.fixId ?? '');
      state.doctorFindings = state.doctorFindings.filter((f) => f.fix !== fixId);
      state.doctorJournal.unshift({
        tsEpoch: Math.floor(Date.now() / 1000),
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
