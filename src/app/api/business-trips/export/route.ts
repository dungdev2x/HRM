import { withAuth } from '@/lib/api';
import { buildWorkbook, excelResponse, type ExcelColumn } from '@/lib/export/excel';
import { buildTablePdf, pdfResponse, type PdfColumn } from '@/lib/export/pdf';
import { todayString } from '@/lib/format';
import { getAccessScope } from '@/lib/scope';
import { listBusinessTripsForExport } from '@/services/business-trip.service';
import { BUSINESS_TRIP_STATUS_LABELS, TRANSPORT_LABELS } from '@/types/business-trip';

const COLUMNS: (ExcelColumn & PdfColumn)[] = [
  { header: 'Mã NV', key: 'employee_code', width: 10 },
  { header: 'Họ tên', key: 'employee_name', width: 24 },
  { header: 'Phòng ban', key: 'department_name', width: 22 },
  { header: 'Nơi công tác', key: 'destination', width: 22 },
  { header: 'Mục đích', key: 'purpose', width: 30 },
  { header: 'Từ ngày', key: 'start_date', format: 'date', width: 12 },
  { header: 'Đến ngày', key: 'end_date', format: 'date', width: 12 },
  { header: 'Số ngày', key: 'total_days', format: 'decimal', width: 9 },
  { header: 'Phương tiện', key: 'transport_label', width: 14 },
  { header: 'Chi phí dự kiến', key: 'estimated_cost', format: 'money', width: 16 },
  { header: 'Tạm ứng', key: 'advance_amount', format: 'money', width: 14 },
  { header: 'Trạng thái', key: 'status_label', width: 14 },
];

/** GET /api/business-trips/export?format=xlsx|pdf&status=&department_id=&from=&to=&search= */
export const GET = withAuth(
  async ({ req, user }) => {
    const sp = req.nextUrl.searchParams;
    const scope = await getAccessScope(user, 'business_trips');
    const rows = (
      await listBusinessTripsForExport(scope, {
        status: sp.get('status') ?? undefined,
        department_id: sp.get('department_id') ?? undefined,
        from: sp.get('from') ?? undefined,
        to: sp.get('to') ?? undefined,
        search: sp.get('search') ?? undefined,
      })
    ).map((t) => ({ ...t, transport_label: TRANSPORT_LABELS[t.transport], status_label: BUSINESS_TRIP_STATUS_LABELS[t.status] }));
    const filename = `don-cong-tac-${todayString()}`;
    const title = 'Danh sách đơn công tác';
    if (sp.get('format') === 'pdf') {
      return pdfResponse(await buildTablePdf({ title, columns: COLUMNS, rows, totals: true }), `${filename}.pdf`);
    }
    return excelResponse(await buildWorkbook([{ name: 'Công tác', title, columns: COLUMNS, rows, totals: true }]), `${filename}.xlsx`);
  },
  { module: 'business_trips' },
);
