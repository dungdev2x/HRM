import { ok, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { cancelDocument } from '@/services/document.service';

export const POST = withAuth<{ id: string }>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    await cancelDocument(id);
    await writeAudit({ user, action: 'cancel', entity: 'generated_document', entityId: id, req });
    return ok({ id }, 'Đã hủy văn bản');
  },
  { module: 'contracts', action: 'manage' },
);
