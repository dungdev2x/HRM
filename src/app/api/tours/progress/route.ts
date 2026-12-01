import { z } from 'zod';
import { ok, parseBody, withAuth } from '@/lib/api';
import { resetTourProgress, saveTourProgress } from '@/services/tour.service';

const progressSchema = z.object({
  tour_key: z.string().min(1).max(80),
  status: z.enum(['completed', 'dismissed']),
  last_step: z.coerce.number().int().min(0).max(500).default(0),
});

/** POST /api/tours/progress { tour_key, status, last_step } */
export const POST = withAuth(async ({ req, user }) => {
  const input = await parseBody(req, progressSchema);
  await saveTourProgress(user, input.tour_key, input.status, input.last_step);
  return ok(null);
});

/** DELETE /api/tours/progress -> xem lai tat ca tour */
export const DELETE = withAuth(async ({ user }) => {
  await resetTourProgress(user);
  return ok(null, 'Đã đặt lại tiến độ hướng dẫn');
});
