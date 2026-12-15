import { z } from 'zod';

/** Mirrors `LicenseStatus` in src-tauri/src/services/license/mod.rs. */
export const licenseStatusSchema = z.object({
  enforced: z.boolean(),
  activated: z.boolean(),
  plan: z.string().nullable(),
  modules: z.array(z.string()),
  features: z.array(z.string()),
  expiresAt: z.number().nullable(),
});
export type LicenseStatus = z.infer<typeof licenseStatusSchema>;
