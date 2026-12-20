import { z } from 'zod';
import { CMD } from '../../commands';
import {
  archiveResultSchema,
  archivedProjectsSchema,
  bulkResultSchema,
  chatsSchema,
  claudeProjectsSchema,
  claudeSearchResultsSchema,
  claudeSettingsSchema,
  projectTokenUsageSchema,
  sessionContextAnalysisSchema,
} from '@/features/archiver/api/archiver.schema';
import type { MockEntry, MockState } from '../types';

type Row = Record<string, unknown>;

const stringList = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : []);

/** Move live chats into the archive folder for `dirName` (ArchivedProject shape). */
function moveToArchive(state: MockState, dirName: string, chats: Row[]): void {
  if (!chats.length) return;
  const files = chats.map((c) => String(c.file));
  state.claudeSessions = state.claudeSessions.filter((s) => !files.includes(String(s.file)));
  let entry = state.claudeArchived.find((a) => a.dirName === dirName);
  if (!entry) {
    entry = { folder: dirName || 'archive', dirName: dirName || null, totalBytes: 0, chats: [] };
    state.claudeArchived.push(entry);
  }
  (entry.chats as Row[]).push(...chats);
  entry.totalBytes = Number(entry.totalBytes) + chats.length * 4096;
}

/** Remove `files` (all when empty) from an archive entry; drops the entry once empty. */
function takeChats(state: MockState, entry: Row | undefined, files: string[]): Row[] {
  if (!entry) return [];
  const chats = entry.chats as Row[];
  const taken = chats.filter((c) => !files.length || files.includes(String(c.file)));
  entry.chats = chats.filter((c) => !taken.includes(c));
  if (!(entry.chats as Row[]).length) {
    state.claudeArchived = state.claudeArchived.filter((a) => a !== entry);
  }
  return taken;
}

export const archiverHandlers = {
  [CMD.CLAUDE_INSTALLED]: {
    schema: z.boolean(),
    handler: (_args, state) => state.claudeInstalled,
  },
  [CMD.CLAUDE_PROJECTS]: {
    schema: claudeProjectsSchema,
    handler: (_args, state) => state.claudeProjects as z.infer<typeof claudeProjectsSchema>,
  },
  [CMD.CLAUDE_SESSIONS]: {
    schema: chatsSchema,
    handler: (_args, state) => state.claudeSessions as z.infer<typeof chatsSchema>,
  },
  // Shapes follow commands/archiver.rs: archive → ArchiveResult, the rest → BulkResult.
  [CMD.CLAUDE_ARCHIVE]: {
    mutates: true,
    schema: archiveResultSchema,
    handler: (args, state) => {
      const dirName = String(args.dirName ?? '');
      const chats = state.claudeSessions.map((s) => ({ ...s }));
      if (args.apply !== false) moveToArchive(state, dirName, chats);
      return { candidates: chats.map((c) => String(c.file)), moved: chats.length, skipped: [] };
    },
  },
  [CMD.CLAUDE_ARCHIVE_FILES]: {
    mutates: true,
    schema: bulkResultSchema,
    handler: (args, state) => {
      const files = stringList(args.files);
      const chats = state.claudeSessions.filter((s) => files.includes(String(s.file)));
      moveToArchive(state, String(args.dirName ?? ''), chats);
      return { done: chats.length, skipped: files.filter((f) => !chats.some((c) => c.file === f)) };
    },
  },
  [CMD.CLAUDE_ARCHIVED]: {
    schema: archivedProjectsSchema,
    handler: (_args, state) => state.claudeArchived as z.infer<typeof archivedProjectsSchema>,
  },
  [CMD.CLAUDE_RESTORE]: {
    mutates: true,
    schema: bulkResultSchema,
    handler: (args, state) => {
      const entry = state.claudeArchived.find((a) => a.dirName === String(args.dirName ?? ''));
      const restored = takeChats(state, entry, stringList(args.files));
      state.claudeSessions.push(...restored);
      return { done: restored.length, skipped: [] };
    },
  },
  [CMD.CLAUDE_DELETE]: {
    mutates: true,
    schema: bulkResultSchema,
    handler: (args, state) => {
      const entry = state.claudeArchived.find((a) => a.folder === String(args.folder ?? ''));
      const deleted = takeChats(state, entry, stringList(args.files));
      return { done: deleted.length, skipped: [] };
    },
  },
  [CMD.CLAUDE_DELETE_LIVE]: {
    mutates: true,
    schema: bulkResultSchema,
    handler: (args, state) => {
      const files = stringList(args.files);
      const before = state.claudeSessions.length;
      state.claudeSessions = state.claudeSessions.filter((s) => !files.includes(String(s.file)));
      return { done: before - state.claudeSessions.length, skipped: [] };
    },
  },
  [CMD.CLAUDE_SETTINGS]: {
    schema: claudeSettingsSchema,
    handler: (_args, state) => state.claudeSettings as z.infer<typeof claudeSettingsSchema>,
  },
  [CMD.CLAUDE_SET_RETENTION]: {
    mutates: true,
    handler: (args, state) => {
      state.claudeSettings = {
        ...state.claudeSettings,
        cleanupPeriodDays: Number(args.days ?? 90),
      };
    },
  },
  [CMD.CLAUDE_SEARCH_TRANSCRIPTS]: {
    schema: claudeSearchResultsSchema,
    handler: () => [],
  },
  [CMD.CLAUDE_EXPORT_MARKDOWN]: {
    schema: z.string(),
    handler: () =>
      '# Claude Code Session\n\n**User**: Implement database explorer\n**Assistant**: Added PostgreSQL schema inspector',
  },
  [CMD.CLAUDE_SESSION_CONTEXT]: {
    schema: sessionContextAnalysisSchema,
    handler: () => ({
      totalTokens: 45000,
      maxTokens: 200000,
      pctUsed: 22.5,
      userTokens: 8000,
      assistantTokens: 12000,
      toolResultTokens: 25000,
      largeItems: [
        { label: 'schema.json', tokenEstimate: 15000, pct: 33.3 },
        { label: 'git diff', tokenEstimate: 7000, pct: 15.5 },
      ],
      recommendation: 'Context is healthy. 155,000 tokens remaining in active window.',
    }),
  },
  [CMD.CLAUDE_PROJECT_USAGE]: {
    schema: projectTokenUsageSchema,
    handler: () => ({
      inputTokens: 120500,
      outputTokens: 24300,
      cacheReadTokens: 450000,
      estimatedCostUsd: 4.82,
    }),
  },
} satisfies Record<string, MockEntry>;
