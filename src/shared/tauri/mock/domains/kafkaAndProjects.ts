import { z } from 'zod';
import { CMD } from '../../commands';
import {
  clusterOverviewSchema,
  configEntrySchema,
  consumeResultSchema,
  groupDetailSchema,
  groupListSchema,
  kafkaClusterSchema,
  kafkaTestResultSchema,
  topicDetailSchema,
  topicListSchema,
} from '@/features/kafka/api/kafka.schema';
import {
  discoveredProjectSchema,
  gitHubStatusSchema,
  savedCommandSchema,
  workspaceConfigSchema,
  workspaceStepResultSchema,
} from '@/features/projects/api/projects.schema';
import { projectProfileSchema } from '@/features/projects/api/runner.schema';
import {
  blueprintDiffReportSchema,
  macBlueprintSchema,
} from '@/features/blueprint/api/blueprint.schema';
import { GOLDEN_FIXTURES } from '../scenarios/default';
import type { MockEntry } from '../types';

export const kafkaAndProjectHandlers = {
  [CMD.KAFKA_LIST_CLUSTERS]: {
    schema: z.array(kafkaClusterSchema),
    handler: (_args, state) => state.kafkaClusters as z.infer<typeof kafkaClusterSchema>[],
  },
  [CMD.KAFKA_ADD_CLUSTER]: {
    mutates: true,
    schema: kafkaClusterSchema,
    handler: (args, state) => {
      const input = (args.input as Record<string, unknown>) ?? {};
      const cluster = {
        ...(GOLDEN_FIXTURES.kafka.cluster as Record<string, unknown>),
        id: `k-${Date.now()}`,
        name: String(input.name ?? 'New Cluster'),
        bootstrap: Array.isArray(input.bootstrap) ? input.bootstrap : ['localhost:9092'],
      };
      state.kafkaClusters.push(cluster);
      return cluster as z.infer<typeof kafkaClusterSchema>;
    },
  },
  [CMD.KAFKA_UPDATE_CLUSTER]: {
    mutates: true,
    schema: kafkaClusterSchema,
    handler: (args, state) => {
      const input = (args.input as Record<string, unknown>) ?? {};
      const existing = state.kafkaClusters.find((c) => c.id === input.id) ?? state.kafkaClusters[0];
      Object.assign(existing, input);
      return existing as z.infer<typeof kafkaClusterSchema>;
    },
  },
  [CMD.KAFKA_REMOVE_CLUSTER]: {
    mutates: true,
    handler: (args, state) => {
      const id = String(args.id ?? '');
      state.kafkaClusters = state.kafkaClusters.filter((c) => c.id !== id);
    },
  },
  [CMD.KAFKA_TEST_CONNECTION]: {
    schema: kafkaTestResultSchema,
    handler: () => GOLDEN_FIXTURES.kafka.test as z.infer<typeof kafkaTestResultSchema>,
  },
  [CMD.KAFKA_PING]: {
    schema: kafkaTestResultSchema,
    handler: () => GOLDEN_FIXTURES.kafka.test as z.infer<typeof kafkaTestResultSchema>,
  },
  [CMD.KAFKA_OVERVIEW]: {
    schema: clusterOverviewSchema,
    handler: () => GOLDEN_FIXTURES.kafka.overview as z.infer<typeof clusterOverviewSchema>,
  },
  [CMD.KAFKA_TOPICS]: {
    schema: topicListSchema,
    handler: () => GOLDEN_FIXTURES.kafka.topics as z.infer<typeof topicListSchema>,
  },
  [CMD.KAFKA_TOPIC_DETAIL]: {
    schema: topicDetailSchema,
    handler: () => GOLDEN_FIXTURES.kafka.topicDetail as z.infer<typeof topicDetailSchema>,
  },
  [CMD.KAFKA_GROUPS]: {
    schema: groupListSchema,
    handler: () => GOLDEN_FIXTURES.kafka.groups as z.infer<typeof groupListSchema>,
  },
  [CMD.KAFKA_GROUP_DETAIL]: {
    schema: groupDetailSchema,
    handler: () => GOLDEN_FIXTURES.kafka.groupDetail as z.infer<typeof groupDetailSchema>,
  },
  [CMD.KAFKA_CONSUME]: {
    schema: consumeResultSchema,
    handler: () => GOLDEN_FIXTURES.kafka.consume as z.infer<typeof consumeResultSchema>,
  },
  [CMD.KAFKA_BROKER_CONFIGS]: {
    schema: z.array(configEntrySchema),
    handler: () => [
      {
        name: 'log.retention.hours',
        value: '168',
        source: 'default',
        isDefault: true,
        readOnly: true,
        sensitive: false,
        documentation: null,
      },
    ],
  },
  [CMD.PROJECTS_DISCOVER]: {
    schema: z.array(discoveredProjectSchema),
    handler: (_args, state) => state.projects as z.infer<typeof discoveredProjectSchema>[],
  },
  [CMD.PROJECTS_PROFILE]: {
    schema: projectProfileSchema,
    handler: () => GOLDEN_FIXTURES.projectProfile as z.infer<typeof projectProfileSchema>,
  },
  [CMD.PROJECTS_CREATE_ENV]: {
    mutates: true,
    schema: z.string(),
    handler: () => '.env',
  },
  [CMD.PROJECTS_STOP_PROCESS]: {
    mutates: true,
    handler: () => undefined,
  },
  [CMD.PROJECTS_OPEN_IN]: {
    mutates: true,
    handler: () => undefined,
  },
  [CMD.PROJECTS_GIT_FETCH]: {
    mutates: true,
    handler: () => undefined,
  },
  [CMD.PROJECTS_DELETE_MERGED_BRANCHES]: {
    mutates: true,
    schema: z.array(z.string()),
    handler: () => [],
  },
  [CMD.PROJECTS_GET_GITHUB_STATUS]: {
    schema: gitHubStatusSchema,
    handler: () => ({
      ghInstalled: true,
      loggedIn: true,
      pullRequests: [],
      ciStatus: 'passing',
    }),
  },
  [CMD.PROJECTS_LIST_WORKSPACES]: {
    schema: z.array(workspaceConfigSchema),
    handler: (_args, state) => state.workspaces as z.infer<typeof workspaceConfigSchema>[],
  },
  [CMD.PROJECTS_SAVE_WORKSPACE]: {
    mutates: true,
    schema: workspaceConfigSchema,
    handler: (args, state) => {
      const ws = (args.workspace as Record<string, unknown>) ?? {
        id: `ws-${Date.now()}`,
        name: 'Dev Workspace',
        steps: [],
      };
      state.workspaces.push(ws);
      return ws as z.infer<typeof workspaceConfigSchema>;
    },
  },
  [CMD.PROJECTS_DELETE_WORKSPACE]: {
    mutates: true,
    handler: (args, state) => {
      const id = String(args.id ?? '');
      state.workspaces = state.workspaces.filter((w) => w.id !== id);
    },
  },
  [CMD.PROJECTS_START_WORKSPACE]: {
    mutates: true,
    schema: z.array(workspaceStepResultSchema),
    handler: () => [],
  },
  [CMD.PROJECTS_STOP_WORKSPACE]: {
    mutates: true,
    schema: z.array(workspaceStepResultSchema),
    handler: () => [],
  },
  [CMD.PROJECTS_LIST_SAVED_COMMANDS]: {
    schema: z.array(savedCommandSchema),
    handler: (_args, state) => state.savedCommands as z.infer<typeof savedCommandSchema>[],
  },
  [CMD.PROJECTS_SAVE_COMMAND]: {
    mutates: true,
    schema: savedCommandSchema,
    handler: (args, state) => {
      const cmd = (args.command as Record<string, unknown>) ?? {
        id: `cmd-${Date.now()}`,
        label: 'Test',
        command: 'npm test',
      };
      state.savedCommands.push(cmd);
      return cmd as z.infer<typeof savedCommandSchema>;
    },
  },
  [CMD.PROJECTS_DELETE_COMMAND]: {
    mutates: true,
    handler: (args, state) => {
      const id = String(args.id ?? '');
      state.savedCommands = state.savedCommands.filter((c) => c.id !== id);
    },
  },
  [CMD.BLUEPRINT_EXPORT]: {
    schema: macBlueprintSchema,
    handler: () => ({
      schemaVersion: 1,
      exportedAtEpoch: Math.floor(Date.now() / 1000),
      macHostname: 'MacBook-Pro.local',
      brewfile: 'brew "redis"\n',
      remoteHosts: [],
      tunnels: [],
      workspaces: [],
      savedCommands: [],
      macleanRules: {
        protectedNames: ['node_modules', '.git'],
        projectRoots: ['~/Projects'],
        nextIdleDays: 7,
        logAgeDays: 14,
        staleNodeModulesDays: 30,
      },
      vscodeExtensions: [],
    }),
  },
  [CMD.BLUEPRINT_ANALYZE_IMPORT]: {
    schema: blueprintDiffReportSchema,
    handler: () => ({
      missingFormulae: [],
      missingCasks: [],
      missingTaps: [],
      missingHosts: [],
      conflictingHosts: [],
      missingWorkspaces: [],
      missingExtensions: [],
      macleanRulesDifferent: false,
    }),
  },
  [CMD.BLUEPRINT_APPLY_HOMEBREW]: {
    mutates: true,
    handler: () => undefined,
  },
  [CMD.BLUEPRINT_APPLY_HOSTS]: {
    mutates: true,
    schema: z.number(),
    handler: () => 0,
  },
  [CMD.BLUEPRINT_APPLY_WORKSPACES]: {
    mutates: true,
    schema: z.number(),
    handler: () => 0,
  },
  [CMD.BLUEPRINT_APPLY_EXTENSIONS]: {
    mutates: true,
    schema: z.number(),
    handler: () => 0,
  },
} satisfies Record<string, MockEntry>;
