import { useState } from 'react';
import {
  AlertTriangle,
  ChevronRight,
  FolderSearch,
  Lock,
  Sparkles,
  Terminal,
  Trash2,
} from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { formatBytes, formatRelative } from '@/shared/lib/format';
import { Button } from '@/shared/ui/Button';
import { useReveal } from '@/features/maclean/api/macleanMutations';
import { useAppDispatch } from '@/shared/state/hooks';
import { openTerminal } from '@/shared/state/terminalsSlice';
import { ipc, CMD } from '@/shared/tauri';
import { macleanKeys } from '@/features/maclean/api/keys';
import type { SafetyClass } from '@/features/maclean/api/maclean.schema';
import type { NodeActionsProps } from './SpaceExplorer.types';

// Supported tool cleanup commands for known registry rules
const TOOL_ACTIONS: Record<string, { label: string; command: string }> = {
  pnpm_store: { label: 'pnpm store prune', command: 'pnpm store prune' },
  cargo_cache: { label: 'cargo cache', command: 'cargo cache --autoclean' },
  homebrew_cache: { label: 'brew cleanup', command: 'brew cleanup --prune=all' },
  npm_cache: { label: 'npm cache clean', command: 'npm cache clean --force' },
  yarn_cache: { label: 'yarn cache clean', command: 'yarn cache clean --all' },
  go_cache: { label: 'go clean cache', command: 'go clean -cache -modcache' },
  docker_cache: { label: 'docker prune', command: 'docker system prune -f' },
};

const SAFETY_EXPLANATION: Record<SafetyClass, string> = {
  safe_cache: 'Temporary copies and caches. Apps recreate them on their own when needed.',
  rebuildable: 'Build files or package caches. Your next build or install brings them back.',
  container_vm: 'Container images or virtual disk data. Recreated on demand.',
  sdk: 'Toolchain or simulator files. Can be re-downloaded if needed.',
  ai_model: 'Downloaded AI model weights. Re-downloading takes time; check before removing.',
  personal: 'Files or folders in your home area. Moved to Trash so you can put them back.',
  protected: 'Protected by your rules or macOS. Stackroost will not remove it.',
};

const tilde = (p: string) => p.replace(/^\/Users\/[^/]+/, '~');

export const NodeActions = ({ node, onNavigate }: NodeActionsProps) => {
  const dispatch = useAppDispatch();
  const reveal = useReveal();
  const qc = useQueryClient();
  const [trashError, setTrashError] = useState<string | null>(null);

  const trashNode = useMutation({
    mutationFn: (nodeId: number) => ipc(CMD.MACLEAN_INDEX_TRASH_NODE, { nodeId }, z.string()),
    onSuccess: () => {
      setTrashError(null);
      void qc.invalidateQueries({ queryKey: macleanKeys.indexSummary() });
      void qc.invalidateQueries({ queryKey: macleanKeys.report() });
    },
    onError: (err: unknown) => {
      setTrashError(err instanceof Error ? err.message : String(err));
    },
  });

  const tool = node.ruleId ? TOOL_ACTIONS[node.ruleId] : null;
  const isProtected = node.protected || node.safety === 'protected' || node.kind === 'locked';
  const canNavigate = node.hasChildren || node.kind === 'dir' || node.kind === 'package';
  const lastChanged = node.mtime > 0 ? formatRelative(node.mtime * 1000) : '—';

  const handleOpenTerminal = () => {
    const cwd =
      node.kind === 'dir' ? node.path : node.path.substring(0, node.path.lastIndexOf('/'));
    dispatch(
      openTerminal({
        target: {
          type: 'workspace',
          command: `cd "${cwd}" && exec $SHELL`,
          projectPath: cwd,
        },
        title: node.name,
      }),
    );
  };

  const handleToolClean = () => {
    if (!tool) return;
    dispatch(
      openTerminal({
        target: {
          type: 'workspace',
          command: tool.command,
          projectPath: node.path,
        },
        title: tool.label,
      }),
    );
  };

  return (
    <aside className="flex flex-col gap-4 rounded-[24px] p-6 shadow-edge glass">
      <div>
        <h3 className="font-display text-[22px] leading-tight font-semibold tracking-tight break-words text-fg">
          {node.name}
        </h3>
        <p className="mt-1 font-mono text-xs break-all text-fg-muted" title={node.path}>
          {tilde(node.path)}
        </p>
      </div>

      <div className="flex gap-6">
        <div>
          <div className="text-xs text-fg-muted">Size</div>
          <div className="text-lg font-semibold text-fg tabular-nums">
            {formatBytes(node.allocatedBytes)}
          </div>
        </div>
        <div>
          <div className="text-xs text-fg-muted">Last changed</div>
          <div className="text-lg font-semibold text-fg">{lastChanged}</div>
        </div>
      </div>

      <p className="text-sm leading-relaxed text-fg-muted">
        {SAFETY_EXPLANATION[isProtected ? 'protected' : node.safety]}
        {node.sharedBytes > 0 &&
          ` Shares ${formatBytes(node.sharedBytes)} via hardlinks or APFS clones.`}
        {node.dataless && ' Stored in iCloud (takes minimal local disk space).'}
      </p>

      {canNavigate && onNavigate && (
        <Button variant="primary" size="md" className="w-full" onClick={() => onNavigate(node)}>
          Look inside
          <ChevronRight className="size-4" />
        </Button>
      )}

      {isProtected ? (
        <div className="flex items-center gap-2.5 text-[13px] text-fg-muted">
          <Lock className="size-4 shrink-0" aria-hidden />
          <span>Protected. Stackroost will not remove it.</span>
        </div>
      ) : (
        <Button
          variant="glass"
          size="md"
          className="w-full"
          onClick={() => trashNode.mutate(node.id)}
          disabled={trashNode.isPending}
          title="Move to Trash"
        >
          <Trash2 className="size-4" />
          {trashNode.isPending ? 'Moving to Trash…' : 'Move to Trash…'}
        </Button>
      )}

      {tool && (
        <Button
          variant="outline"
          size="sm"
          onClick={handleToolClean}
          className="w-full gap-1.5 text-xs text-primary"
          title={`Run ${tool.command} in terminal`}
        >
          <Sparkles className="size-3.5" />
          Clean via {tool.label}
        </Button>
      )}

      <div className="flex flex-wrap gap-2">
        <Button
          variant="glass"
          size="sm"
          onClick={() => reveal.mutate(node.path)}
          disabled={reveal.isPending}
          title="Show in Finder"
        >
          <FolderSearch className="size-3.5" />
          Show in Finder
        </Button>

        <Button variant="glass" size="sm" onClick={handleOpenTerminal} title="Open in Terminal">
          <Terminal className="size-3.5" />
          Open in Terminal
        </Button>
      </div>

      {trashError && (
        <div className="flex items-center gap-1.5 text-xs text-destructive">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          <span>{trashError}</span>
        </div>
      )}
    </aside>
  );
};
