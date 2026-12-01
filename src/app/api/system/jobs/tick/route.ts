import { timingSafeEqual } from 'node:crypto';
import type { NextRequest } from 'next/server';
import { handleError, ok } from '@/lib/api';
import { UnauthorizedError } from '@/lib/errors';
import { runDueJobs } from '@/jobs/runner';
import { JOB_TICK_HEADER, jobTickToken } from '@/jobs/tick-token';

/** POST /api/system/jobs/tick - goi noi bo moi phut tu instrumentation.ts (xac thuc bang token, khong can dang nhap) */
export async function POST(req: NextRequest) {
  try {
    const given = Buffer.from(req.headers.get(JOB_TICK_HEADER) ?? '');
    const expected = Buffer.from(jobTickToken());
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) throw new UnauthorizedError('Token không hợp lệ');
    const outcomes = await runDueJobs();
    return ok(outcomes);
  } catch (err) {
    return handleError(err);
  }
}
