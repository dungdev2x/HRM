import { withAuth } from '@/lib/api';
import { buildWorkbook, excelResponse, type ExcelColumn } from '@/lib/export/excel';
import { buildTablePdf, pdfResponse, type PdfColumn } from '@/lib/export/pdf';
import { getInsuranceChanges } from '@/services/payroll-report.service';
import { INSURANCE_CHANGE_TYPE_LABELS } from '@/types/payroll';

const COLUMNS: (ExcelColumn & PdfColumn)[] = [
  { header: 'STT', key: 'stt', format: 'number', width: 6 },
  { header: 'Mã NV', key: 'employee_code', width: 10 },
  { header: 'Họ tên', key: 'employee_name', width: 24 },
  { header: 'Số sổ BHXH', key: 'social_insurance_no', width: 14 },
  { header: 'Phòng ban', key: 'department_name', width: 18 },
  { header: 'Loại', key: 'change_label', width: 14 },
  { header: 'Lý do', key: 'reason', width: 26 },
  { header: 'Từ ngày', key: 'effective_date', format: 'date', width: 12 },
  { header: 'Mức đóng cũ', key: 'old_salary', format: 'money', width: 16 },
  { header: 'Mức đóng mới', key: 'new_salary', format: 'money', width: 16 },
];

/** GET /api/payroll-reports/insurance?year=&month=&format=xlsx|pdf */
export const GET = withAuth(
  async ({ req }) => {
    const sp = req.nextUrl.searchParams;
    const now = new Date();
    const year = Number(sp.get('year')) || now.getFullYear();
    const month = Number(sp.get('month')) || now.getMonth() + 1;
    const rows = (await getInsuranceChanges(year, month)).map((r, i) => ({
      ...r,
      stt: i + 1,
      change_label: INSURANCE_CHANGE_TYPE_LABELS[r.change_type],
    })) as unknown as Record<string, unknown>[];
    const title = `Danh sách lao động tăng / giảm / điều chỉnh đóng BHXH tháng ${month}/${year}`;
    const subtitle = 'Tham khảo theo mẫu D02-LT; cần đối chiếu với biểu mẫu hiện hành của cơ quan BHXH trước khi nộp.';
    if (sp.get('format') === 'pdf') {
      return pdfResponse(await buildTablePdf({ title, subtitle, columns: COLUMNS, rows, landscape: true }), `bhxh-${year}-${month}.pdf`);
    }
    return excelResponse(await buildWorkbook([{ name: `BHXH ${month}-${year}`, title, subtitle, columns: COLUMNS, rows }]), `bhxh-${year}-${month}.xlsx`);
  },
  { module: 'payroll', action: 'manage' },
);
