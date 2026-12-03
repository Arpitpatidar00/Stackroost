import { formatBytes } from '@/shared/lib/format';
import { Card } from '@/features/maclean/components/Card';
import { Button } from '@/shared/ui/Button';
import { ExternalLink, Layers } from 'lucide-react';
import {
  useOpenSoftwareUpdate,
  useOpenApp,
  useThinSnapshots,
} from '@/features/maclean/api/macleanMutations';
import type { CausesListProps } from './CausesList.types';

/** Root causes, biggest first, each with actionable buttons when available. */
export const CausesList = ({ causes }: CausesListProps) => {
  const openSoftwareUpdate = useOpenSoftwareUpdate();
  const openApp = useOpenApp();
  const thinSnapshots = useThinSnapshots();

  return (
    <Card title="Root causes">
      <ol className="divide-y divide-border">
        {causes.map((c, i) => {
          const isUpdate = c.fix.includes('Software Update') || c.text.includes('update');
          const isDocker = c.fix.includes('Docker') || c.text.includes('Docker');
          const isSnapshot = c.fix.includes('snapshot') || c.text.includes('snapshot');

          return (
            <li
              key={c.text}
              className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm"
            >
              <div className="flex min-w-0 flex-1 items-start gap-3">
                <span className="w-5 shrink-0 pt-0.5 font-semibold text-fg-subtle tabular-nums">
                  {i + 1}.
                </span>
                <div className="min-w-0 space-y-0.5">
                  <p className="text-fg">
                    {c.bytes != null && (
                      <span className="mr-1.5 font-semibold text-warn tabular-nums">
                        {formatBytes(c.bytes)}
                      </span>
                    )}
                    {c.text}
                  </p>
                  <p className="text-fg-muted">{c.fix}</p>
                </div>
              </div>

              <div className="shrink-0">
                {isUpdate && (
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

                {isDocker && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => openApp.mutate('Docker')}
                    className="gap-1.5 text-xs"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Open Docker
                  </Button>
                )}

                {isSnapshot && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => thinSnapshots.mutate()}
                    disabled={thinSnapshots.isPending}
                    className="gap-1.5 text-xs"
                  >
                    <Layers className="h-3.5 w-3.5" />
                    {thinSnapshots.isPending ? 'Thinning…' : 'Thin Snapshots'}
                  </Button>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </Card>
  );
};
