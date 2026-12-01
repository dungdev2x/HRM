import type { JobSchedule } from '../types/security';

export interface JobResult {
  processed: number;
  message: string;
}

/**
 * Dinh nghia 1 tac vu dinh ky. Module khac dang ky bang:
 *
 *   import { registerJob } from '@/jobs/registry';
 *   registerJob({ key: 'approvals.escalate', name: '...', description: '...', schedule: 'hourly', run: async () => ({ processed: 0, message: '' }) });
 *
 * va them dong import file dang ky vao src/jobs/definitions.ts (ham registerBuiltinJobs).
 */
export interface JobDefinition {
  /** Khoa duy nhat, dang 'module.ten' */
  key: string;
  name: string;
  description: string;
  schedule: JobSchedule;
  run: () => Promise<JobResult>;
}
