import { useState } from 'react';
import { FolderSearch, Terminal, Trash2, Sparkles, AlertTriangle } from 'lucide-react';
import { Button } from '@/shared/ui/Button';
import { useReveal } from '@/features/maclean/api/macleanMutations';
import { useAppDispatch } from '@/shared/state/hooks';
import { openTerminal } from '@/shared/state/terminalsSlice';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ipc, CMD } from '@/shared/tauri';
import { z } from 'zod';
import { macleanKeys } from '@/features/maclean/api/keys';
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

export const NodeActions = ({ node }: NodeActionsProps) => {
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
    <div className="space-y-2 rounded-lg border border-border bg-card/60 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="truncate text-xs font-semibold text-fg" title={node.name}>
          Selected: {node.name}
        </span>
        <div className="flex items-center gap-1.5">
          {tool && (
            <Button
              variant="outline"
              size="sm"
              onClick={handleToolClean}
              className="gap-1.5 text-xs text-primary"
              title={`Run ${tool.command} in terminal`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              Clean via {tool.label}
            </Button>
          )}

          <Button
            variant="ghost"
            size="sm"
            onClick={() => reveal.mutate(node.path)}
            disabled={reveal.isPending}
            className="gap-1.5 text-xs"
            title="Reveal in Finder"
          >
            <FolderSearch className="h-3.5 w-3.5" />
            Reveal
          </Button>

          <Button
            variant="ghost"
            size="sm"
            onClick={handleOpenTerminal}
            className="gap-1.5 text-xs"
            title="Open folder in Terminal"
          >
            <Terminal className="h-3.5 w-3.5" />
            Terminal
          </Button>

          <Button
            variant="destructive"
            size="sm"
            onClick={() => trashNode.mutate(node.id)}
            disabled={isProtected || trashNode.isPending}
            className="gap-1.5 text-xs"
            title={isProtected ? 'Protected path cannot be moved to Trash' : 'Move to Trash'}
          >
            <Trash2 className="h-3.5 w-3.5" />
            {trashNode.isPending ? 'Trashing…' : 'Move to Trash'}
          </Button>
        </div>
      </div>

      {trashError && (
        <div className="flex items-center gap-1.5 text-xs text-destructive">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          <span>{trashError}</span>
        </div>
      )}
    </div>
  );
};
