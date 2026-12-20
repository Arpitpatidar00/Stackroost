import { archiverHandlers } from './domains/archiver';
import { brewHandlers } from './domains/brew';
import { doctorHandlers } from './domains/doctor';
import { dockerAndDatabaseHandlers } from './domains/dockerAndDatabases';
import { kafkaAndProjectHandlers } from './domains/kafkaAndProjects';
import { macleanHandlers } from './domains/maclean';
import { opsAndToolHandlers } from './domains/opsAndTools';
import { portsHandlers } from './domains/ports';
import { remoteHandlers } from './domains/remote';
import { systemHandlers } from './domains/system';
import type { MockRegistry } from './types';

export const REGISTRY: MockRegistry = {
  ...systemHandlers,
  ...brewHandlers,
  ...portsHandlers,
  ...doctorHandlers,
  ...archiverHandlers,
  ...macleanHandlers,
  ...remoteHandlers,
  ...dockerAndDatabaseHandlers,
  ...kafkaAndProjectHandlers,
  ...opsAndToolHandlers,
};
