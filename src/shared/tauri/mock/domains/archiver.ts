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
import type { MockEntry } from '../types';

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
  [CMD.CLAUDE_ARCHIVE]: {
    mutates: true,
    schema: archiveResultSchema,
    handler: (args, state) => {
      const dirName = String(args.dirName ?? '');
      const count = state.claudeSessions.length;
      state.claudeArchived.push({
        dirName,
        displayName: dirName,
        sessions: count,
        totalBytes: 102400,
      });
      return { archived: count, skipped: 0, totalBytes: 102400 };
    },
  },
  [CMD.CLAUDE_ARCHIVE_FILES]: {
    mutates: true,
    schema: archiveResultSchema,
    handler: (args) => {
      const files = Array.isArray(args.files) ? args.files : [];
      return { archived: files.length, skipped: 0, totalBytes: files.length * 4096 };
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
      const dirName = String(args.dirName ?? '');
      state.claudeArchived = state.claudeArchived.filter((a) => a.dirName !== dirName);
      return { ok: 1, failed: 0 };
    },
  },
  [CMD.CLAUDE_DELETE]: {
    mutates: true,
    schema: bulkResultSchema,
    handler: (args, state) => {
      const dirName = String(args.dirName ?? '');
      state.claudeArchived = state.claudeArchived.filter((a) => a.dirName !== dirName);
      return { ok: 1, failed: 0 };
    },
  },
  [CMD.CLAUDE_DELETE_LIVE]: {
    mutates: true,
    schema: bulkResultSchema,
    handler: (args, state) => {
      const files = Array.isArray(args.files) ? args.files.map(String) : [];
      state.claudeSessions = state.claudeSessions.filter((s) => !files.includes(String(s.file)));
      return { ok: files.length, failed: 0 };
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
