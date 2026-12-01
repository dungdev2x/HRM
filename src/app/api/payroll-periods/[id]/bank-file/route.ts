import { parseId, withAuth } from '@/lib/api';
import { buildBankFile } from '@/services/payroll-bank.service';

type Params = { id: string };

/** GET /api/payroll-periods/:id/bank-file?bank=generic|vcb|tcb|bidv -> file chuyen khoan luong */
export const GET = withAuth<Params>(
  async ({ req, params }) => {
    const file = await buildBankFile(parseId(params.id), req.nextUrl.searchParams.get('bank'));
    const body = typeof file.body === 'string' ? file.body : new Uint8Array(file.body);
    return new Response(body, {
      headers: {
        'Content-Type': file.contentType,
        'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(file.filename)}`,
      },
    });
  },
  { module: 'payroll', action: 'manage' },
);
