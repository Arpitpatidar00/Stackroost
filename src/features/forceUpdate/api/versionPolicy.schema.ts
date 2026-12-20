import { z } from 'zod';

/** Mirrors `services::version_policy::VersionStatus` (Rust) field for field. */
export const versionStatusSchema = z.object({
  currentVersion: z.string(),
  minimumVersion: z.string().nullable(),
  latestVersion: z.string().nullable(),
  message: z.string().nullable(),
  updateRequired: z.boolean(),
  source: z.enum(['live', 'cached', 'none']),
  fetchedAt: z.number().int(),
});

export type VersionStatus = z.infer<typeof versionStatusSchema>;
