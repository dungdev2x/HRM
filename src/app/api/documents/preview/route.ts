import { ok, parseBody, withAuth } from '@/lib/api';
import { previewDocument } from '@/services/document.service';
import { documentPreviewSchema } from '@/validations/document';

/** POST /api/documents/preview -> { html } da tron du lieu va loc an toan */
export const POST = withAuth(
  async ({ req }) => {
    const input = await parseBody(req, documentPreviewSchema);
    return ok({ html: await previewDocument(input) });
  },
  { module: 'contracts', action: 'manage' },
);
