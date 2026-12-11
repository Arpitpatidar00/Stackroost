import { Clock, ExternalLink, FolderSearch, Lock, Trash2 } from 'lucide-react';
import { formatBytes } from '@/shared/lib/format';
import { Button } from '@/shared/ui/Button';
import {
  useEmptyTrash,
  useOpenSoftwareUpdate,
  useOpenUsersAndGroups,
  useReveal,
} from '@/features/maclean/api/macleanMutations';
import type { WorthALookProps } from './WorthALook.types';

/** Reported only: nothing here is deleted automatically. Interactive actions
 *  let the user address insights with one click (native confirm where mutating). */
export const WorthALook = ({ insights, causes = [] }: WorthALookProps) => {
  const emptyTrash = useEmptyTrash();
  const openSoftwareUpdate = useOpenSoftwareUpdate();
  const openUsersAndGroups = useOpenUsersAndGroups();
  const reveal = useReveal();

  return (
    <section className="flex flex-col gap-3.5 rounded-[28px] p-6 shadow-edge glass">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="font-display text-lg font-semibold text-fg">Good to know</h3>
        <span className="text-xs text-fg-subtle">Reported only</span>
      </div>

      {causes.length > 0 && (
        <ul className="space-y-3">
          {causes.map((c, idx) => (
            <li
              key={`${c.text}-${idx}`}
              className="flex gap-3 text-sm leading-relaxed text-fg-muted"
            >
              <span className="mt-0.5 flex shrink-0 text-warning" aria-hidden>
                <Clock className="size-[18px]" />
              </span>
              <span className="min-w-0 flex-1">
                <strong className="font-medium text-fg">
                  {c.bytes != null ? `${formatBytes(c.bytes)} · ` : ''}
                  {c.text}
                </strong>{' '}
                {c.fix}
              </span>
            </li>
          ))}
        </ul>
      )}

      {insights.length > 0 && (
        <ul className="space-y-3">
          {insights.map((n) => (
            <li
              key={n.id}
              className="flex flex-wrap items-start justify-between gap-3 text-sm leading-relaxed"
            >
              <div className="flex min-w-0 flex-1 gap-3">
                <span className="mt-0.5 flex shrink-0 text-warning" aria-hidden>
                  <Clock className="size-[18px]" />
                </span>
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-fg">{n.text}</p>
                  {n.detail.length > 0 && (
                    <ul className="space-y-0.5 text-xs text-fg-muted">
                      {n.detail.map((d) => (
                        <li
                          key={d}
                          className="flex items-center gap-2 truncate font-mono"
                          title={d}
                        >
                          <span className="truncate">{d}</span>
                          {d.includes('~') && (
                            <button
                              type="button"
                              onClick={() => {
                                const pathPart = d.split('·')[0]?.trim();
                                if (pathPart) reveal.mutate(pathPart);
                              }}
                              className="cursor-pointer text-[11px] text-primary hover:underline"
                            >
                              Reveal
                            </button>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              <div className="shrink-0">
                {n.id === 'trash' && (
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={() => emptyTrash.mutate()}
                    disabled={emptyTrash.isPending}
                    className="gap-1.5 text-xs"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {emptyTrash.isPending ? 'Emptying…' : 'Empty Trash…'}
                  </Button>
                )}

                {n.id === 'pending_update' && (
                  <Button
                    variant="glass"
                    size="sm"
                    onClick={() => openSoftwareUpdate.mutate()}
                    className="gap-1.5 text-xs"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Software Update
                  </Button>
                )}

                {n.id === 'other_users' && (
                  <Button
                    variant="glass"
                    size="sm"
                    onClick={() => openUsersAndGroups.mutate()}
                    className="gap-1.5 text-xs"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Users & Groups
                  </Button>
                )}

                {n.id === 'ios_backups' && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => reveal.mutate('~/Library/Application Support/MobileSync/Backup')}
                    className="gap-1.5 text-xs"
                  >
                    <FolderSearch className="h-3.5 w-3.5" />
                    Reveal Backups
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-auto flex gap-3 border-t border-hairline pt-3 text-sm leading-relaxed text-fg-muted">
        <span className="mt-0.5 flex shrink-0 text-fg-muted" aria-hidden>
          <Lock className="size-[18px]" />
        </span>
        <span>
          <strong className="font-medium text-fg">Your code is never touched.</strong> Source files,
          .git, .env and protected folders stay put.
        </span>
      </div>
    </section>
  );
};
