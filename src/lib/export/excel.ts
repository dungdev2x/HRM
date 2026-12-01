import 'server-only';
import ExcelJS from 'exceljs';

/**
 * Xuat Excel (.xlsx) dung chung cho moi bao cao.
 *
 *   const buf = await buildWorkbook([{ name: 'Nhân viên', title: 'Danh sách nhân viên', columns, rows }]);
 *   return excelResponse(buf, 'nhan-vien.xlsx');
 */

export type ExcelCellFormat = 'text' | 'number' | 'decimal' | 'money' | 'percent' | 'date' | 'datetime';

export interface ExcelColumn {
  header: string;
  /** Khoa trong moi dong du lieu */
  key: string;
  /** Do rong cot (ky tu) */
  width?: number;
  format?: ExcelCellFormat;
}

export interface ExcelSheet {
  name: string;
  /** Dong tieu de lon phia tren bang (tuy chon) */
  title?: string;
  /** Dong mo ta duoi tieu de (vd bo loc da ap dung) */
  subtitle?: string;
  columns: ExcelColumn[];
  rows: Record<string, unknown>[];
  /** Them dong tong cong cho cac cot so (money/number/decimal) */
  totals?: boolean;
}

const NUM_FMT: Partial<Record<ExcelCellFormat, string>> = {
  number: '#,##0',
  decimal: '#,##0.0#',
  money: '#,##0" ₫"',
  percent: '0.0"%"',
  date: 'dd/mm/yyyy',
  datetime: 'dd/mm/yyyy hh:mm',
};

function toCellValue(value: unknown, format: ExcelCellFormat | undefined): ExcelJS.CellValue {
  if (value === null || value === undefined || value === '') return null;
  if (format === 'date' || format === 'datetime') {
    const s = String(value);
    const d = new Date(s.length <= 10 ? `${s}T00:00:00Z` : `${s.replace(' ', 'T')}Z`);
    return Number.isNaN(d.getTime()) ? s : d;
  }
  if (format && format !== 'text') {
    const n = Number(value);
    return Number.isFinite(n) ? n : String(value);
  }
  if (typeof value === 'boolean') return value ? 'Có' : 'Không';
  return typeof value === 'number' ? value : String(value);
}

export async function buildWorkbook(sheets: ExcelSheet[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'HRM System';
  wb.created = new Date();
  for (const sheet of sheets) {
    const ws = wb.addWorksheet(sheet.name.slice(0, 31));
    let rowIdx = 1;
    if (sheet.title) {
      ws.mergeCells(rowIdx, 1, rowIdx, Math.max(1, sheet.columns.length));
      const c = ws.getCell(rowIdx, 1);
      c.value = sheet.title;
      c.font = { bold: true, size: 14 };
      rowIdx++;
    }
    if (sheet.subtitle) {
      ws.mergeCells(rowIdx, 1, rowIdx, Math.max(1, sheet.columns.length));
      const c = ws.getCell(rowIdx, 1);
      c.value = sheet.subtitle;
      c.font = { italic: true, color: { argb: 'FF666666' } };
      rowIdx++;
    }
    if (sheet.title || sheet.subtitle) rowIdx++;

    const headerRow = ws.getRow(rowIdx);
    sheet.columns.forEach((col, i) => {
      const cell = headerRow.getCell(i + 1);
      cell.value = col.header;
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F5AD6' } };
      cell.alignment = { vertical: 'middle', wrapText: true };
      cell.border = { bottom: { style: 'thin', color: { argb: 'FFCCCCCC' } } };
      ws.getColumn(i + 1).width = col.width ?? Math.min(40, Math.max(12, col.header.length + 4));
    });
    headerRow.height = 22;
    const firstDataRow = rowIdx + 1;

    for (const r of sheet.rows) {
      rowIdx++;
      const row = ws.getRow(rowIdx);
      sheet.columns.forEach((col, i) => {
        const cell = row.getCell(i + 1);
        cell.value = toCellValue(r[col.key], col.format);
        const fmt = col.format ? NUM_FMT[col.format] : undefined;
        if (fmt) cell.numFmt = fmt;
      });
    }

    if (sheet.totals && sheet.rows.length > 0) {
      rowIdx++;
      const row = ws.getRow(rowIdx);
      row.getCell(1).value = 'Tổng cộng';
      row.font = { bold: true };
      sheet.columns.forEach((col, i) => {
        if (i === 0 || !['money', 'number', 'decimal'].includes(col.format ?? '')) return;
        const letter = ws.getColumn(i + 1).letter;
        const cell = row.getCell(i + 1);
        cell.value = { formula: `SUM(${letter}${firstDataRow}:${letter}${rowIdx - 1})` };
        const fmt = col.format ? NUM_FMT[col.format] : undefined;
        if (fmt) cell.numFmt = fmt;
      });
    }
    ws.views = [{ state: 'frozen', ySplit: firstDataRow - 1 }];
    ws.autoFilter = { from: { row: firstDataRow - 1, column: 1 }, to: { row: firstDataRow - 1, column: sheet.columns.length } };
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}

/** Doc file Excel tai len -> danh sach dong (theo dong tieu de dau tien) */
export async function readWorkbookRows(buffer: ArrayBuffer, sheetIndex = 0): Promise<{ headers: string[]; rows: Record<string, unknown>[] }> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  const ws = wb.worksheets[sheetIndex];
  if (!ws) return { headers: [], rows: [] };
  const headers: string[] = [];
  ws.getRow(1).eachCell({ includeEmpty: true }, (cell, col) => {
    headers[col - 1] = String(cell.text ?? '').trim();
  });
  const rows: Record<string, unknown>[] = [];
  ws.eachRow((row, idx) => {
    if (idx === 1) return;
    const obj: Record<string, unknown> = {};
    let hasValue = false;
    headers.forEach((h, i) => {
      if (!h) return;
      const cell = row.getCell(i + 1);
      let v: unknown = cell.value;
      if (v && typeof v === 'object' && 'result' in (v as object)) v = (v as { result: unknown }).result;
      if (v && typeof v === 'object' && 'text' in (v as object)) v = (v as { text: unknown }).text;
      if (v instanceof Date) v = v.toISOString().slice(0, v.getUTCHours() || v.getUTCMinutes() ? 16 : 10).replace('T', ' ');
      if (v !== null && v !== undefined && v !== '') hasValue = true;
      obj[h] = v ?? null;
    });
    if (hasValue) rows.push(obj);
  });
  return { headers: headers.filter(Boolean), rows };
}

/** Tra file xlsx ve trinh duyet */
export function excelResponse(buffer: Buffer, filename: string): Response {
  return new Response(new Uint8Array(buffer), {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`,
    },
  });
}
