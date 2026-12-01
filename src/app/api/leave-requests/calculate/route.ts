import { z } from 'zod';
import { ok, withAuth } from '@/lib/api';
import { requiredDate } from '@/lib/validation';
import { calculateLeaveDays } from '@/services/leave-request.service';
import { LEAVE_SESSIONS } from '@/types';

const querySchema = z.object({
  start_date: requiredDate('Từ ngày'),
  end_date: requiredDate('Đến ngày'),
  start_session: z.enum(LEAVE_SESSIONS).default('full'),
  end_session: z.enum(LEAVE_SESSIONS).default('full'),
});

/** GET /api/leave-requests/calculate?start_date=&end_date=&start_session=&end_session= -> { total_days } */
export const GET = withAuth(
  async ({ req }) => {
    const sp = req.nextUrl.searchParams;
    const q = querySchema.parse({
      start_date: sp.get('start_date') ?? undefined,
      end_date: sp.get('end_date') ?? undefined,
      start_session: sp.get('start_session') ?? undefined,
      end_session: sp.get('end_session') ?? undefined,
    });
    return ok({ total_days: await calculateLeaveDays(q.start_date, q.end_date, q.start_session, q.end_session) });
  },
  { module: 'leave' },
);
