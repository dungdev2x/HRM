import { withAuth } from '@/lib/api';
import { buildWorkbook, excelResponse } from '@/lib/export/excel';
import { buildTablePdf, pdfResponse } from '@/lib/export/pdf';
import { leaderboard, listLedger } from '@/services/points.service';
import { POINT_SOURCE_LABELS } from '@/types/points';

/** GET ?format=xlsx|pdf - so diem (500 dong gan nhat) + bang xep hang */
export const GET = withAuth(
  async ({ req }) => {
    const format = req.nextUrl.searchParams.get('format') === 'pdf' ? 'pdf' : 'xlsx';
    const [ledger, board] = await Promise.all([listLedger(500), leaderboard('all', 100)]);
    const ledgerRows = ledger.map((l) => ({
      created_at: l.created_at,
      employee_code: l.employee_code,
      employee_name: l.employee_name,
      source: POINT_SOURCE_LABELS[l.source_type],
      reason: l.reason,
      points: l.points,
    }));
    const ledgerCols = [
      { header: 'Thời gian', key: 'created_at', format: 'datetime' as const, width: 18 },
      { header: 'Mã NV', key: 'employee_code', width: 10 },
      { header: 'Nhân viên', key: 'employee_name', width: 24 },
      { header: 'Nguồn', key: 'source', width: 22 },
      { header: 'Nội dung', key: 'reason', width: 40 },
      { header: 'Điểm', key: 'points', format: 'number' as const, width: 10 },
    ];
    if (format === 'pdf') {
      const buf = await buildTablePdf({
        title: 'Sổ điểm thưởng',
        subtitle: '500 giao dịch gần nhất',
        columns: ledgerCols.map((c) => ({ header: c.header, key: c.key, format: c.format === 'datetime' ? ('date' as const) : c.format })),
        rows: ledgerRows,
        landscape: true,
      });
      return pdfResponse(buf, 'so-diem-thuong.pdf');
    }
    const buf = await buildWorkbook([
      { name: 'Sổ điểm', title: 'Sổ điểm thưởng (500 giao dịch gần nhất)', columns: ledgerCols, rows: ledgerRows, totals: true },
      {
        name: 'Xếp hạng',
        title: 'Bảng xếp hạng điểm kiếm được',
        columns: [
          { header: 'Nhân viên', key: 'full_name', width: 26 },
          { header: 'Phòng ban', key: 'department_name', width: 24 },
          { header: 'Điểm', key: 'points', format: 'number', width: 12 },
        ],
        rows: board.map((b) => ({ ...b })),
      },
    ]);
    return excelResponse(buf, 'diem-thuong.xlsx');
  },
  { module: 'points', action: 'manage' },
);
