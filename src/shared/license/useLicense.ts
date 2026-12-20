import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ipc, ipcVoid, CMD } from '@/shared/tauri';
import { licenseStatusSchema, type LicenseStatus } from './license.schema';

const queryKey = ['license'] as const;

export function useLicense() {
  return useQuery({
    queryKey,
    queryFn: () => ipc(CMD.LICENSE_STATUS, undefined, licenseStatusSchema),
  });
}

function useLicenseMutation<V>(run: (vars: V) => Promise<LicenseStatus>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSuccess: (status) => qc.setQueryData(queryKey, status),
  });
}

export const useActivateLicense = () =>
  useLicenseMutation((licenseKey: string) =>
    ipc(CMD.LICENSE_ACTIVATE, { licenseKey }, licenseStatusSchema),
  );

/** "Continue with Google": pending until the user finishes (or cancels) in the browser. */
export const useConnectLicense = () =>
  useLicenseMutation<void>(() => ipc(CMD.LICENSE_CONNECT, undefined, licenseStatusSchema));

export const cancelConnectLicense = () => ipcVoid(CMD.LICENSE_CONNECT_CANCEL);

export const useRefreshLicense = () =>
  useLicenseMutation<void>(() => ipc(CMD.LICENSE_REFRESH, undefined, licenseStatusSchema));

export const useDeactivateLicense = () =>
  useLicenseMutation<void>(() => ipc(CMD.LICENSE_DEACTIVATE, undefined, licenseStatusSchema));

export const openLicenseWebsite = (page: 'pricing' | 'account' | 'download') =>
  ipcVoid(CMD.LICENSE_OPEN_WEBSITE, { page });
