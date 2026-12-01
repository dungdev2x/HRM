import 'server-only';
import { query } from '@/lib/db';
import { buildWorkbook, type ExcelColumn } from '@/lib/export/excel';
import { BANK_FILE_FORMATS, type BankFileFormat } from '@/types/payroll';
import { exportPeriodCsv, getPeriod } from './payroll.service';
import { getSetting } from './settings.service';

/**
 * File chuyen khoan luong theo mau ngan hang.
 * LUU Y: thu tu / ten cot chi mang tinh tham khao - can doi chieu voi mau file ma ngan hang cung cap
 * (moi ngan hang / goi dich vu doanh nghiep co the khac nhau) truoc khi dung that.
 */

interface BankRow {
  employee_code: string;
  full_name: string;
  bank_name: string | null;
  bank_account_no: string | null;
  bank_account_name: string | null;
  net_salary: number;
}

export interface BankFile {
  filename: string;
  contentType: string;
  body: Buffer | string;
}

/** Bo dau tieng Viet: "Nguyễn Văn Đạt" -> "Nguyen Van Dat" */
export function removeVietnameseDiacritics(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

interface BankLayout {
  sheet: string;
  columns: ExcelColumn[];
}

/** Cot theo tung ngan hang (tham khao) */
const LAYOUTS: Record<Exclude<BankFileFormat, 'generic'>, BankLayout> = {
  vcb: {
    sheet: 'Vietcombank',
    columns: [
      { header: 'STT', key: 'stt', width: 6, format: 'number' },
      { header: 'Số tài khoản', key: 'account', width: 20 },
      { header: 'Tên người hưởng', key: 'name', width: 30 },
      { header: 'Số tiền', key: 'amount', width: 16, format: 'number' },
      { header: 'Nội dung chuyển khoản', key: 'content', width: 36 },
      { header: 'Ngân hàng hưởng', key: 'bank', width: 20 },
    ],
  },
  tcb: {
    sheet: 'Techcombank',
    columns: [
      { header: 'STT', key: 'stt', width: 6, format: 'number' },
      { header: 'Tên người thụ hưởng', key: 'name', width: 30 },
      { header: 'Số tài khoản', key: 'account', width: 20 },
      { header: 'Ngân hàng thụ hưởng', key: 'bank', width: 20 },
      { header: 'Số tiền', key: 'amount', width: 16, format: 'number' },
      { header: 'Nội dung', key: 'content', width: 36 },
    ],
  },
  bidv: {
    sheet: 'BIDV',
    columns: [
      { header: 'STT', key: 'stt', width: 6, format: 'number' },
      { header: 'Số tài khoản người hưởng', key: 'account', width: 22 },
      { header: 'Tên người hưởng', key: 'name', width: 30 },
      { header: 'Số tiền', key: 'amount', width: 16, format: 'number' },
      { header: 'Diễn giải', key: 'content', width: 36 },
      { header: 'Ngân hàng', key: 'bank', width: 20 },
    ],
  },
};

export function isBankFileFormat(v: string | null | undefined): v is BankFileFormat {
  return !!v && (BANK_FILE_FORMATS as readonly string[]).includes(v);
}

/** Tao file chuyen khoan cho ky luong; format bo trong -> lay theo cau hinh payroll.bank_file_format */
export async function buildBankFile(periodId: number, format?: string | null): Promise<BankFile> {
  const configured = await getSetting('payroll.bank_file_format');
  const fmt: BankFileFormat = isBankFileFormat(format) ? format : isBankFileFormat(configured) ? configured : 'generic';
  if (fmt === 'generic') {
    const { filename, content } = await exportPeriodCsv(periodId);
    return { filename, contentType: 'text/csv; charset=utf-8', body: content };
  }
  const period = await getPeriod(periodId);
  const rows = await query<BankRow>(
    `SELECT e.employee_code, e.full_name, e.bank_name, e.bank_account_no, e.bank_account_name, ps.net_salary
     FROM payslips ps JOIN employees e ON e.id = ps.employee_id
     WHERE ps.payroll_period_id = ? AND ps.net_salary > 0 ORDER BY e.employee_code`,
    [periodId],
  );
  const layout = LAYOUTS[fmt];
  const data = rows.map((r, i) => ({
    stt: i + 1,
    account: r.bank_account_no ?? '',
    name: removeVietnameseDiacritics(r.bank_account_name ?? r.full_name).toUpperCase(),
    amount: Math.round(Number(r.net_salary)),
    content: removeVietnameseDiacritics(`Luong thang ${period.month}/${period.year} - ${r.employee_code}`),
    bank: r.bank_name ?? '',
  }));
  const body = await buildWorkbook([
    {
      name: layout.sheet,
      columns: layout.columns,
      rows: data,
      totals: true,
    },
  ]);
  return {
    filename: `chuyen-khoan-${fmt}-${period.code}.xlsx`,
    contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    body,
  };
}
