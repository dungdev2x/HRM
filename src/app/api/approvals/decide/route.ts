import { ok, parseBody, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { AppError } from '@/lib/errors';
import { decideByType } from '@/services/approval-dispatch.service';
import type { ApprovalRequestType } from '@/types/approval';
import { bulkDecisionSchema } from '@/validations/approval';

export interface BulkDecisionFailure {
  request_type: ApprovalRequestType;
  request_id: number;
  error: string;
}

export interface BulkDecisionResult {
  succeeded: number;
  /** So don da ket thuc (duyet het hoac tu choi) */
  finalized: number;
  failed: BulkDecisionFailure[];
}

/** POST /api/approvals/decide { items: [{request_type, request_id}], decision, reject_reason? } - duyet hang loat tu Hop duyet */
export const POST = withAuth(
  async ({ req, user }) => {
    const input = await parseBody(req, bulkDecisionSchema);
    const result: BulkDecisionResult = { succeeded: 0, finalized: 0, failed: [] };
    for (const item of input.items) {
      try {
        const r = await decideByType(item.request_type, item.request_id, user, input.decision, input.reject_reason);
        result.succeeded++;
        if (r.final) result.finalized++;
        await writeAudit({
          user,
          action: input.decision === 'approved' ? 'approve' : 'reject',
          entity: item.request_type,
          entityId: item.request_id,
          description: 'Duyệt từ Hộp duyệt',
          changes: { decision: input.decision, reject_reason: input.reject_reason, step: r.current_step, final: r.final },
          req,
        });
      } catch (err) {
        result.failed.push({
          request_type: item.request_type,
          request_id: item.request_id,
          error: err instanceof AppError ? err.message : 'Lỗi không xác định',
        });
        if (!(err instanceof AppError)) console.error('[APPROVALS] bulk decide', err);
      }
    }
    const verb = input.decision === 'approved' ? 'duyệt' : 'từ chối';
    const message =
      result.failed.length === 0
        ? `Đã ${verb} ${result.succeeded} đơn`
        : `Đã ${verb} ${result.succeeded} đơn, ${result.failed.length} đơn lỗi: ${result.failed.map((f) => f.error).join('; ')}`;
    return ok(result, message);
  },
  { module: 'approvals' },
);
