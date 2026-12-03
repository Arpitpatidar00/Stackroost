import { Trash2, ExternalLink, FolderSearch } from 'lucide-react';
import { Card } from '@/features/maclean/components/Card';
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
export const WorthALook = ({ insights }: WorthALookProps) => {
  const emptyTrash = useEmptyTrash();
  const openSoftwareUpdate = useOpenSoftwareUpdate();
  const openUsersAndGroups = useOpenUsersAndGroups();
  const reveal = useReveal();

  return (
    <Card
      title="Worth a look"
      aside={<span className="text-xs text-fg-subtle">Reported only</span>}
    >
      {insights.length === 0 ? (
        <p className="px-5 py-3 text-sm text-fg-muted">Nothing notable. Nice and tidy.</p>
      ) : (
        <ul className="divide-y divide-border">
          {insights.map((n) => (
            <li
              key={n.id}
              className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm"
            >
              <div className="min-w-0 flex-1 space-y-1">
                <p className="text-fg">{n.text}</p>
                {n.detail.length > 0 && (
                  <ul className="space-y-0.5 text-xs text-fg-muted">
                    {n.detail.map((d) => (
                      <li key={d} className="flex items-center gap-2 truncate font-mono" title={d}>
                        <span className="truncate">{d}</span>
                        {d.includes('~') && (
                          <button
                            type="button"
                            onClick={() => {
                              const pathPart = d.split('·')[0]?.trim();
                              if (pathPart) reveal.mutate(pathPart);
                            }}
                            className="text-[11px] text-primary hover:underline"
                          >
                            Reveal
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Action buttons per insight */}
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
                    variant="secondary"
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
                    variant="secondary"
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
    </Card>
  );
};
