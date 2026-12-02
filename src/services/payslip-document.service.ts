import 'server-only';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Content, TableCell } from 'pdfmake/interfaces';
import { execute, query, queryOne } from '@/lib/db';
import { AppError, NotFoundError } from '@/lib/errors';
import { buildPdf } from '@/lib/export/pdf';
import { appUrl, escapeHtml, queueEmail, renderEmail, sendPendingEmails } from '@/lib/mailer';
import { numberToVietnameseWords } from '@/lib/vn-number-words';
import { PIT_METHOD_LABELS } from '@/types/common';
import type { PayslipItem, PayslipItemType, PayslipWithEmployee } from '@/types/payroll';
import { getPeriod } from './payroll.service';
import { getSettings } from './settings.service';

/**
 * Phieu luong dang PDF (A4) va gui phieu luong qua email.
 * File PDF gui email duoc luu tai storage/payslips/<ma ky>/<ma NV>.pdf (thu muc storage/ khong dua vao git).
 */

const STORAGE_DIR = path.join(process.cwd(), 'storage', 'payslips');

const nf = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 });
const df = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 });
const money = (v: number | null | undefined): string => `${nf.format(Number(v ?? 0))} ₫`;

const SELECT_PAYSLIP = `
  SELECT ps.*, e.employee_code, e.full_name AS employee_name, d.name AS department_name, p.name AS position_name,
    pp.code AS period_code, pp.name AS period_name, e.bank_name, e.bank_account_no
  FROM payslips ps
  JOIN employees e ON e.id = ps.employee_id
  JOIN payroll_periods pp ON pp.id = ps.payroll_period_id
  LEFT JOIN departments d ON d.id = ps.department_id
  LEFT JOIN positions p ON p.id = e.position_id`;

interface PayslipForDocument {
  payslip: PayslipWithEmployee;
  items: PayslipItem[];
}

async function loadPayslip(id: number): Promise<PayslipForDocument> {
  const payslip = await queryOne<PayslipWithEmployee>(`${SELECT_PAYSLIP} WHERE ps.id = ?`, [id]);
  if (!payslip) throw new NotFoundError('Phiếu lương');
  const items = await query<PayslipItem>('SELECT * FROM payslip_items WHERE payslip_id = ? ORDER BY sort_order', [id]);
  return { payslip, items };
}

function itemTable(title: string, items: PayslipItem[], total?: number): Content {
  const body: TableCell[][] = [[{ text: title, style: 'th', colSpan: 2 }, {}]];
  for (const it of items) body.push([{ text: it.name }, { text: money(it.amount), alignment: 'right' }]);
  if (items.length === 0) body.push([{ text: 'Không có', color: '#94a3b8', colSpan: 2 }, {}]);
  if (total !== undefined) body.push([{ text: 'Tổng', bold: true }, { text: money(total), bold: true, alignment: 'right' }]);
  return {
    table: { widths: ['*', 'auto'], body },
    layout: {
      fillColor: (row: number) => (row === 0 ? '#4f46e5' : null),
      hLineColor: () => '#e2e8f0',
      vLineColor: () => '#e2e8f0',
      hLineWidth: () => 0.5,
      vLineWidth: () => 0.5,
    },
  };
}

/** Tao file PDF phieu luong */
export async function buildPayslipPdf(payslipId: number): Promise<{ buffer: Buffer; filename: string; data: PayslipWithEmployee }> {
  const { payslip: p, items } = await loadPayslip(payslipId);
  const company = await getSettings('company');
  const byType = (t: PayslipItemType): PayslipItem[] => items.filter((i) => i.item_type === t);
  const deductions = byType('deduction');
  // Thanh phan cong thuc loai "chi hien thi" (thu nhap / khau tru cong thuc da nam trong cac dong o tren)
  const formulaInfo = await query<{ component_name: string; amount: number }>(
    "SELECT component_name, amount FROM payslip_component_values WHERE payslip_id = ? AND kind = 'info' ORDER BY sort_order",
    [payslipId],
  );
  const deductionTotal = deductions.reduce((s, i) => s + Number(i.amount), 0);

  const info: [string, string][] = [
    ['Mã nhân viên', p.employee_code],
    ['Họ và tên', p.employee_name],
    ['Phòng ban', p.department_name ?? '—'],
    ['Chức vụ', p.position_name ?? '—'],
    ['Ngân hàng', p.bank_name ?? '—'],
    ['Số tài khoản', p.bank_account_no ?? '—'],
    ['Lương cơ bản', money(p.base_salary)],
    ['Tỷ lệ hưởng lương', `${df.format(Number(p.salary_rate))}%`],
    ['Công chuẩn / thực tế', `${df.format(Number(p.standard_work_days))} / ${df.format(Number(p.actual_work_days))}`],
    ['Nghỉ có lương / không lương', `${df.format(Number(p.paid_leave_days))} / ${df.format(Number(p.unpaid_leave_days))}`],
    ['Nghỉ lễ hưởng lương', df.format(Number(p.holiday_days))],
    ['Giờ làm thêm', df.format(Number(p.overtime_hours))],
  ];
  const infoRows: TableCell[][] = [];
  for (let i = 0; i < info.length; i += 2) {
    const a = info[i];
    const b = info[i + 1];
    infoRows.push([
      { text: a[0], color: '#64748b' },
      { text: a[1], bold: true },
      { text: b ? b[0] : '', color: '#64748b' },
      { text: b ? b[1] : '', bold: true },
    ]);
  }

  const taxInfo: TableCell[][] = [
    [{ text: 'Thông tin thuế TNCN', style: 'th', colSpan: 2 }, {}],
    [{ text: 'Cách tính thuế' }, { text: PIT_METHOD_LABELS[p.pit_method] ?? p.pit_method, alignment: 'right' }],
    [{ text: 'Người phụ thuộc' }, { text: String(p.dependents_count), alignment: 'right' }],
    [{ text: 'Giảm trừ bản thân' }, { text: money(p.personal_deduction), alignment: 'right' }],
    [{ text: 'Giảm trừ người phụ thuộc' }, { text: money(p.dependent_deduction), alignment: 'right' }],
    [{ text: 'Thu nhập làm thêm miễn thuế' }, { text: money(p.overtime_tax_exempt), alignment: 'right' }],
    [{ text: 'Thu nhập tính thuế' }, { text: money(p.taxable_income), alignment: 'right' }],
  ];
  const lineLayout = {
    fillColor: (row: number) => (row === 0 ? '#4f46e5' : null),
    hLineColor: () => '#e2e8f0',
    vLineColor: () => '#e2e8f0',
    hLineWidth: () => 0.5,
    vLineWidth: () => 0.5,
  };

  const content: Content[] = [
    {
      columns: [
        {
          width: '*',
          stack: [
            { text: company['company.name'] ?? '', bold: true, fontSize: 11 },
            { text: company['company.address'] ?? '', style: 'muted' },
            { text: `MST: ${company['company.tax_code'] ?? ''}`, style: 'muted' },
          ],
        },
        {
          width: 'auto',
          stack: [
            { text: 'PHIẾU LƯƠNG', fontSize: 16, bold: true, alignment: 'right' },
            { text: p.period_name, alignment: 'right', style: 'muted' },
          ],
        },
      ],
    },
    { canvas: [{ type: 'line', x1: 0, y1: 6, x2: 523, y2: 6, lineWidth: 0.8, lineColor: '#cbd5e1' }], margin: [0, 0, 0, 10] },
    {
      table: { widths: ['auto', '*', 'auto', '*'], body: infoRows },
      layout: 'noBorders',
      margin: [0, 0, 0, 12],
    },
    {
      columns: [
        { width: '*', stack: [itemTable('Các khoản thu nhập', byType('earning'), Number(p.gross_income))] },
        { width: 12, text: '' },
        { width: '*', stack: [itemTable('Các khoản khấu trừ', deductions, deductionTotal)] },
      ],
    },
    {
      columns: [
        { width: '*', stack: [{ table: { widths: ['*', 'auto'], body: taxInfo }, layout: lineLayout }] },
        { width: 12, text: '' },
        { width: '*', stack: [itemTable('Doanh nghiệp đóng (không trừ lương)', byType('employer_contribution'))] },
      ],
      margin: [0, 12, 0, 0],
    },
    ...(formulaInfo.length
      ? [
          {
            table: {
              widths: ['*', 'auto'],
              body: [
                [{ text: 'Thông tin tham khảo (theo công thức)', style: 'th', colSpan: 2 }, {}],
                ...formulaInfo.map((f): TableCell[] => [{ text: f.component_name }, { text: df.format(Number(f.amount)), alignment: 'right' }]),
              ],
            },
            layout: lineLayout,
            margin: [0, 12, 0, 0] as [number, number, number, number],
          } as Content,
        ]
      : []),
    {
      table: {
        widths: ['*', 'auto'],
        body: [
          [
            { text: 'THỰC LĨNH', bold: true, fontSize: 12, color: '#4338ca' },
            { text: money(p.net_salary), bold: true, fontSize: 14, color: '#4338ca', alignment: 'right' },
          ],
          [{ text: `Bằng chữ: ${numberToVietnameseWords(Number(p.net_salary))}`, italics: true, colSpan: 2 }, {}],
        ],
      },
      layout: { fillColor: () => '#eef6ff', hLineWidth: () => 0, vLineWidth: () => 0, paddingTop: () => 6, paddingBottom: () => 6 },
      margin: [0, 14, 0, 0],
    },
    ...(p.note ? [{ text: `Ghi chú: ${p.note}`, style: 'muted', margin: [0, 8, 0, 0] as [number, number, number, number] }] : []),
    {
      columns: [
        { width: '*', stack: [{ text: 'Người lập phiếu', bold: true, alignment: 'center' }, { text: '(Ký, ghi rõ họ tên)', style: 'muted', alignment: 'center' }] },
        { width: '*', stack: [{ text: 'Người nhận', bold: true, alignment: 'center' }, { text: '(Ký, ghi rõ họ tên)', style: 'muted', alignment: 'center' }] },
      ],
      margin: [0, 30, 0, 0],
    },
  ];

  const buffer = await buildPdf({
    content,
    info: { title: `Phiếu lương ${p.period_name} - ${p.employee_name}` },
    styles: {
      th: { bold: true, color: '#ffffff' },
      muted: { color: '#64748b', fontSize: 8 },
    },
    footer: (current: number, total: number) => ({
      text: `Phiếu lương ${p.period_code} · ${p.employee_code} · Trang ${current}/${total}`,
      alignment: 'center',
      fontSize: 7,
      color: '#94a3b8',
    }),
  });
  return { buffer, filename: `phieu-luong-${p.period_code}-${p.employee_code}.pdf`, data: p };
}

interface EmailTarget {
  payslip_id: number;
  employee_code: string;
  employee_name: string;
  email: string | null;
}

/** Tao file PDF + them email vao hang doi cho 1 phieu luong */
async function queuePayslipEmail(target: EmailTarget, periodCode: string, periodName: string): Promise<boolean> {
  if (!target.email) return false;
  const { buffer, filename } = await buildPayslipPdf(target.payslip_id);
  const dir = path.join(STORAGE_DIR, periodCode);
  await mkdir(dir, { recursive: true });
  const filePath = path.join(dir, `${target.employee_code}.pdf`);
  await writeFile(filePath, buffer);
  await queueEmail({
    to: target.email,
    toName: target.employee_name,
    subject: `Phiếu lương ${periodName}`,
    category: 'payslip',
    attachmentName: filename,
    attachmentPath: filePath,
    html: renderEmail(
      `Phiếu lương ${periodName}`,
      `<p>Chào ${escapeHtml(target.employee_name)},</p><p>Công ty gửi bạn phiếu lương <strong>${escapeHtml(periodName)}</strong> trong file PDF đính kèm.
       Nếu có thắc mắc về các khoản lương, vui lòng liên hệ phòng Nhân sự - Kế toán.</p>`,
      { label: 'Xem phiếu lương trên hệ thống', url: appUrl(`/payroll/payslips/${target.payslip_id}`) },
    ),
  });
  await execute('UPDATE payslips SET email_sent_at = NOW() WHERE id = ?', [target.payslip_id]);
  return true;
}

const TARGET_SQL = `
  SELECT ps.id AS payslip_id, e.employee_code, e.full_name AS employee_name, COALESCE(e.email, e.personal_email) AS email
  FROM payslips ps JOIN employees e ON e.id = ps.employee_id`;

export interface PayslipEmailResult {
  queued: number;
  no_email: string[];
}

/** Gui phieu luong cua ca ky (chi khi ky da duyet hoac da chi tra) */
export async function sendPeriodPayslips(periodId: number): Promise<PayslipEmailResult> {
  const period = await getPeriod(periodId);
  if (period.status !== 'approved' && period.status !== 'paid') {
    throw new AppError('Chỉ gửi phiếu lương khi kỳ lương đã được duyệt', 422);
  }
  const targets = await query<EmailTarget>(`${TARGET_SQL} WHERE ps.payroll_period_id = ? ORDER BY e.employee_code`, [periodId]);
  const result: PayslipEmailResult = { queued: 0, no_email: [] };
  for (const t of targets) {
    if (await queuePayslipEmail(t, period.code, period.name)) result.queued++;
    else result.no_email.push(`${t.employee_name} (${t.employee_code})`);
  }
  // Gui ngay mot dot; phan con lai do tac vu dinh ky xu ly
  await sendPendingEmails(100).catch((err: unknown) => console.error('[PAYSLIP MAIL]', err));
  return result;
}

/** Gui lai phieu luong cua 1 nhan vien */
export async function resendPayslip(payslipId: number): Promise<void> {
  const target = await queryOne<EmailTarget & { payroll_period_id: number }>(`${TARGET_SQL} WHERE ps.id = ?`, [payslipId]);
  if (!target) throw new NotFoundError('Phiếu lương');
  const period = await getPeriod(target.payroll_period_id);
  if (period.status !== 'approved' && period.status !== 'paid') {
    throw new AppError('Chỉ gửi phiếu lương khi kỳ lương đã được duyệt', 422);
  }
  if (!(await queuePayslipEmail(target, period.code, period.name))) {
    throw new AppError('Nhân viên chưa có email trong hồ sơ', 422);
  }
  await sendPendingEmails(10).catch((err: unknown) => console.error('[PAYSLIP MAIL]', err));
}
