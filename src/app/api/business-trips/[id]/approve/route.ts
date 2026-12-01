import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { approvalDecisionSchema } from '@/lib/validation';
import { approvalResultMessage } from '@/services/approval.helpers';
import { decideBusinessTrip } from '@/services/business-trip.service';

type Params = { id: string };

/** Nguoi duyet do luong duyet xac dinh (kiem tra trong service) */
export const POST = withAuth<Params>(async ({ req, params, user }) => {
  const id = parseId(params.id);
  const decision = await parseBody(req, approvalDecisionSchema);
  const result = await decideBusinessTrip(id, user, decision);
  await writeAudit({ user, action: decision.decision === 'approved' ? 'approve' : 'reject', entity: 'business_trip', entityId: id, changes: decision, req });
  return ok({ id, ...result }, approvalResultMessage(result, 'đơn công tác'));
});
