import { useState } from 'react';
import { MemoryStick } from 'lucide-react';
import { formatBytes } from '@/shared/lib/format';
import { StatusHero } from '@/shared/ui/StatusHero';
import { ErrorPanel } from '@/shared/ui/ErrorPanel';
import { useMemory } from '@/features/maclean/api/useMemory';
import {
  appendMem,
  memoryHeadline,
  memSample,
  type MemSample,
} from '@/features/maclean/utils/memory';
import { MemoryComposition } from '@/features/maclean/components/MemoryComposition';
import { SwapCard } from '@/features/maclean/components/SwapCard';
import { TopAppsCard } from '@/features/maclean/components/TopAppsCard';
import { MemorySkeleton } from '@/features/maclean/components/MemorySkeleton';

export const MemoryPage = () => {
  const mem = useMemory();
  const [history, setHistory] = useState<MemSample[]>([]);
  const m = mem.data;

  // Append each new sample once, during render (no effect re-render pass).
  const [lastSample, setLastSample] = useState(m);
  if (m && m !== lastSample) {
    setLastSample(m);
    setHistory((h) => appendMem(h, memSample(m)));
  }

  const headline = m ? memoryHeadline(m) : null;

  return (
    <div className="flex h-full flex-col">
      <div className="min-h-0 flex-1 overflow-auto">
        <div className="mx-auto w-full max-w-[90rem] space-y-4 py-1 pr-1">
          {mem.isError && !m ? (
            <ErrorPanel
              error={mem.error}
              fallback="Couldn't read memory"
              onRetry={() => void mem.refetch()}
            />
          ) : !m ? (
            <MemorySkeleton />
          ) : (
            <>
              <StatusHero
                icon={MemoryStick}
                tone={headline?.tone}
                title={headline?.title}
                detail={headline?.detail}
                actions={
                  <div className="text-right">
                    <div className="font-display text-3xl font-semibold tracking-tight text-fg tabular-nums">
                      {formatBytes(m.composition.usedBytes)}
                    </div>
                    <div className="text-xs text-fg-muted">
                      in use of {formatBytes(m.composition.totalBytes)} · live
                    </div>
                  </div>
                }
              />
              <MemoryComposition report={m} history={history} />
              <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-2">
                <SwapCard report={m} history={history} />
                <TopAppsCard report={m} />
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
