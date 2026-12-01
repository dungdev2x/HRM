import { createHash } from 'node:crypto';

/** Token noi bo cho endpoint /api/system/jobs/tick (suy ra tu AUTH_SECRET, khong luu o dau ca) */
export function jobTickToken(): string {
  return createHash('sha256').update(`hrm-job-tick:${process.env.AUTH_SECRET ?? ''}`).digest('hex');
}

export const JOB_TICK_HEADER = 'x-hrm-job-token';
