import { parseId, withAuth } from '@/lib/api';
import { documentFileName, exportDocumentDocx, getDocument } from '@/services/document.service';

/** GET /api/documents/:id/docx -> tai file Word */
export const GET = withAuth<{ id: string }>(async ({ params, user }) => {
  const doc = await getDocument(parseId(params.id), user);
  const buf = await exportDocumentDocx(doc);
  return new Response(new Uint8Array(buf), {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(documentFileName(doc, 'docx'))}`,
    },
  });
});
