import { useMutation, useQuery } from '@tanstack/react-query';
import { CMD, ipc, ipcVoid } from '@/shared/tauri';
import { versionStatusSchema } from './versionPolicy.schema';

/** How often a running app re-asks the backend (a raised minimum lands within this). */
const LIVE_INTERVAL_MS = 6 * 60 * 60_000;

/**
 * Forced-update status. The cached answer paints at once (and keeps blocking
 * offline); the live one follows and is re-checked every few hours. Failures
 * are silent: an unreachable server falls back to the cache in Rust.
 */
export function useVersionPolicy() {
  const cached = useQuery({
    queryKey: ['app', 'versionPolicy', 'cached'],
    queryFn: () => ipc(CMD.APP_VERSION_POLICY, { live: false }, versionStatusSchema),
    staleTime: Infinity,
    meta: { silent: true },
  });
  const live = useQuery({
    queryKey: ['app', 'versionPolicy', 'live'],
    queryFn: () => ipc(CMD.APP_VERSION_POLICY, { live: true }, versionStatusSchema),
    staleTime: LIVE_INTERVAL_MS,
    refetchInterval: LIVE_INTERVAL_MS,
    refetchOnWindowFocus: false,
    meta: { silent: true },
  });
  return live.data ?? cached.data ?? null;
}

/** Installs the signed update (native confirm, then relaunch) — the same path as Settings. */
export const useInstallUpdate = () =>
  useMutation({ mutationFn: () => ipcVoid(CMD.APP_INSTALL_UPDATE) });
