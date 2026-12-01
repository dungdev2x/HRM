import { ok, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { sendForSignature } from '@/services/document.service';

/** POST /api/documents/:id/send -> chuyen sang cho ky, thong bao nhan vien */
export const POST = withAuth<{ id: string }>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    await sendForSignature(id);
    await writeAudit({ user, action: 'send_for_signature', entity: 'generated_document', entityId: id, req });
    return ok({ id }, 'Đã gửi văn bản cho nhân viên ký');
  },
  { module: 'contracts', action: 'manage' },
);
