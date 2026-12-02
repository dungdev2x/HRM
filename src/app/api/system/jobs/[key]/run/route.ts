import { ok, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { AppError } from '@/lib/errors';
import { runJobByKey } from '@/jobs/runner';

/** POST /api/system/jobs/:key/run - chay ngay 1 tac vu */
export const POST = withAuth<{ key: string }>(
  async ({ req, params, user }) => {
    const outcome = await runJobByKey(params.key, user.id);
    await writeAudit({ user, action: 'run_job', entity: 'scheduled_job', description: `${params.key}: ${outcome.message}`, req });
    if (outcome.status === 'failed') throw new AppError(`Tác vụ chạy lỗi: ${outcome.message}`, 500);
    if (outcome.status === 'skipped') throw new AppError(outcome.message, 409);
    return ok(outcome, outcome.message);
  },
  { module: 'system', action: 'manage' },
);
