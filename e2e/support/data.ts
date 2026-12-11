import { z } from 'zod';
import { serviceDtoSchema, type ServiceDto } from '@/shared/brew/schemas';
import { portDtoSchema, type PortDto } from '@/features/ports/api/ports.schema';
import { findingSchema } from '@/features/doctor/api/doctor.schema';

type Finding = z.infer<typeof findingSchema>;

export function aService(overrides: Partial<ServiceDto> = {}): ServiceDto {
  return serviceDtoSchema.parse({
    name: 'redis',
    status: 'started',
    pid: 5120,
    cpu: 0.1,
    memoryBytes: 15728640,
    uptimeSecs: 3600,
    port: 6379,
    healthy: true,
    plist: '/opt/homebrew/opt/redis/homebrew.mxcl.redis.plist',
    ...overrides,
  });
}

export function aPort(overrides: Partial<PortDto> = {}): PortDto {
  return portDtoSchema.parse({
    pid: 14210,
    command: 'node',
    user: 'developer',
    port: 3000,
    proto: 'TCP',
    cpu: 1.0,
    memoryBytes: 67108864,
    detached: false,
    project: 'stackroost',
    ...overrides,
  });
}

export function aFinding(overrides: Partial<Finding> = {}): Finding {
  return findingSchema.parse({
    probeId: 'disk_space',
    scope: 'disk',
    severity: 'green',
    tag: 'storage',
    summary: 'Disk Space Healthy',
    explain: '20.6 GB free on system volume.',
    guide: null,
    fix: null,
    ...overrides,
  });
}
