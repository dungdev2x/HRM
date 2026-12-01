import { withAuth } from '@/lib/api';
import { buildWorkbook, excelResponse, type ExcelColumn } from '@/lib/export/excel';
import { buildTablePdf, pdfResponse, type PdfColumn } from '@/lib/export/pdf';
import { getTaxFinalization } from '@/services/payroll-report.service';

const COLUMNS: (ExcelColumn & PdfColumn)[] = [
  { header: 'Mã NV', key: 'employee_code', width: 10 },
  { header: 'Họ tên', key: 'employee_name', width: 24 },
  { header: 'MST', key: 'tax_code', width: 14 },
  { header: 'Số tháng', key: 'months', format: 'number', width: 8 },
  { header: 'Tổng thu nhập', key: 'total_income', format: 'money', width: 16 },
  { header: 'TN chịu thuế', key: 'assessable_income', format: 'money', width: 16 },
  { header: 'Bảo hiểm', key: 'insurance', format: 'money', width: 14 },
  { header: 'Giảm trừ bản thân', key: 'personal_deduction', format: 'money', width: 16 },
  { header: 'Giảm trừ NPT', key: 'dependent_deduction', format: 'money', width: 14 },
  { header: 'TN tính thuế', key: 'annual_taxable_income', format: 'money', width: 16 },
  { header: 'Thuế phải nộp', key: 'tax_due', format: 'money', width: 14 },
  { header: 'Đã khấu trừ', key: 'tax_withheld', format: 'money', width: 14 },
  { header: 'Chênh lệch (+nộp / −hoàn)', key: 'difference', format: 'money', width: 18 },
];

/** GET /api/payroll-reports/tax-finalization?year=&format=xlsx|pdf */
export const GET = withAuth(
  async ({ req }) => {
    const sp = req.nextUrl.searchParams;
    const year = Number(sp.get('year')) || new Date().getFullYear();
    const rows = (await getTaxFinalization(year)) as unknown as Record<string, unknown>[];
    const title = `Quyết toán thuế TNCN năm ${year} (tham khảo)`;
    const subtitle = 'Số liệu tham khảo từ bảng lương đã duyệt, không thay thế tờ khai quyết toán chính thức (mẫu 05/QTT-TNCN).';
    if (sp.get('format') === 'pdf') {
      return pdfResponse(await buildTablePdf({ title, subtitle, columns: COLUMNS, rows, totals: true, landscape: true }), `quyet-toan-tncn-${year}.pdf`);
    }
    return excelResponse(
      await buildWorkbook([{ name: `Quyết toán ${year}`, title, subtitle, columns: COLUMNS, rows, totals: true }]),
      `quyet-toan-tncn-${year}.xlsx`,
    );
  },
  { module: 'payroll', action: 'manage' },
);
