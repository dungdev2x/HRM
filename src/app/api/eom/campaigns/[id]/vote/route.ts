import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { vote, withdrawVote } from '@/services/eom.service';
import { voteSchema } from '@/validations/social';

type Params = { id: string };

export const POST = withAuth<Params>(
  async ({ req, params, user }) => {
    const input = await parseBody(req, voteSchema);
    await vote(parseId(params.id), user, input);
    return ok(null, 'Đã ghi nhận phiếu bình chọn của bạn');
  },
  { module: 'social' },
);

export const DELETE = withAuth<Params>(
  async ({ params, user }) => {
    await withdrawVote(parseId(params.id), user);
    return ok(null, 'Đã rút phiếu bình chọn');
  },
  { module: 'social' },
);
