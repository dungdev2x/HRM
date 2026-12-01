import { parseId, withAuth } from '@/lib/api';
import { pdfResponse } from '@/lib/export/pdf';
import { documentFileName, exportDocumentPdf, getDocument } from '@/services/document.service';

/** GET /api/documents/:id/pdf?inline=1 */
export const GET = withAuth<{ id: string }>(async ({ req, params, user }) => {
  const doc = await getDocument(parseId(params.id), user);
  const buf = await exportDocumentPdf(doc);
  return pdfResponse(buf, documentFileName(doc, 'pdf'), req.nextUrl.searchParams.get('inline') === '1');
});
