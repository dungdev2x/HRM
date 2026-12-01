import { parseId, withAuth } from '@/lib/api';
import { exportPeriodCsv } from '@/services/payroll.service';

type Params = { id: string };

/** GET /api/payroll-periods/:id/export -> file CSV danh sach chuyen khoan */
export const GET = withAuth<Params>(
  async ({ params }) => {
    const { filename, content } = await exportPeriodCsv(parseId(params.id));
    return new Response(content, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${filename}"`,
      },
    });
  },
  { module: 'payroll', action: 'manage' },
);
