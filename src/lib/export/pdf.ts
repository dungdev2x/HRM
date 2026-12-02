import 'server-only';
import path from 'node:path';
import type { Alignment, Content, ContentTable, TDocumentDefinitions } from 'pdfmake/interfaces';

/**
 * Xuat PDF phia server bang pdfmake, font Roboto (ho tro day du tieng Viet).
 *
 *   const buf = await buildTablePdf({ title: 'Danh sách nhân viên', columns, rows });
 *   return pdfResponse(buf, 'nhan-vien.pdf');
 */

const FONT_DIR = path.join(process.cwd(), 'node_modules', 'pdfmake', 'build', 'fonts', 'Roboto');

type PdfMake = typeof import('pdfmake');
let pdfmakeReady: Promise<PdfMake> | null = null;

/**
 * Nap pdfmake khi thuc su tao PDF (khong nap luc import module).
 * Tren moi truong serverless (Vercel), neu pdfmake loi khi khoi tao thi chi rieng thao tac xuat PDF bao loi,
 * cac trang / API chi tinh co import file nay (vd xuat Excel, mau van ban) van chay binh thuong.
 */
function loadPdfMake(): Promise<PdfMake> {
  pdfmakeReady ??= import('pdfmake')
    .then((m) => {
      const pdfmake = ((m as { default?: PdfMake }).default ?? m) as PdfMake;
      setupFonts(pdfmake);
      return pdfmake;
    })
    .catch((err: unknown) => {
      pdfmakeReady = null; // cho phep thu lai lan sau
      throw err;
    });
  return pdfmakeReady;
}

function setupFonts(pdfmake: PdfMake): void {
  pdfmake.setFonts({
    Roboto: {
      normal: path.join(FONT_DIR, 'Roboto-Regular.ttf'),
      bold: path.join(FONT_DIR, 'Roboto-Medium.ttf'),
      italics: path.join(FONT_DIR, 'Roboto-Italic.ttf'),
      bolditalics: path.join(FONT_DIR, 'Roboto-MediumItalic.ttf'),
    },
  });
  // Chi cho phep doc file font cuc bo, chan tai URL tu xa
  pdfmake.setLocalAccessPolicy((p: string) => path.resolve(p).startsWith(FONT_DIR));
  pdfmake.setUrlAccessPolicy(() => false);
}

/** Tao PDF tu document definition tuy y cua pdfmake */
export async function buildPdf(doc: TDocumentDefinitions): Promise<Buffer> {
  const pdfmake = await loadPdfMake();
  const out = pdfmake.createPdf({
    pageSize: 'A4',
    pageMargins: [36, 40, 36, 40],
    defaultStyle: { font: 'Roboto', fontSize: 9 },
    ...doc,
  });
  const buf = await out.getBuffer();
  return Buffer.from(buf);
}

export type PdfCellFormat = 'text' | 'number' | 'money' | 'date' | 'decimal' | 'percent';

export interface PdfColumn {
  header: string;
  key: string;
  format?: PdfCellFormat;
  /** Do rong: '*', 'auto' hoac so */
  width?: string | number;
}

export interface TablePdfOptions {
  title: string;
  subtitle?: string;
  columns: PdfColumn[];
  rows: Record<string, unknown>[];
  /** Ngang (mac dinh khi > 6 cot) */
  landscape?: boolean;
  totals?: boolean;
  /** Ten cong ty / nguoi xuat in o dau trang */
  header?: string;
}

const nf = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 });
const df = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 });

function fmt(value: unknown, format: PdfCellFormat | undefined): string {
  if (value === null || value === undefined || value === '') return '';
  switch (format) {
    case 'money':
      return `${nf.format(Number(value))} ₫`;
    case 'number':
      return nf.format(Number(value));
    case 'decimal':
      return df.format(Number(value));
    case 'percent':
      return `${df.format(Number(value))}%`;
    case 'date': {
      const s = String(value).slice(0, 10).split('-');
      return s.length === 3 ? `${s[2]}/${s[1]}/${s[0]}` : String(value);
    }
    default:
      return typeof value === 'boolean' ? (value ? 'Có' : 'Không') : String(value);
  }
}

const isNumeric = (f?: PdfCellFormat): boolean => f === 'money' || f === 'number' || f === 'decimal' || f === 'percent';
const alignOf = (f?: PdfCellFormat): Alignment => (isNumeric(f) ? 'right' : 'left');

/** PDF dang bang du lieu (dung cho moi bao cao danh sach) */
export async function buildTablePdf(opts: TablePdfOptions): Promise<Buffer> {
  const landscape = opts.landscape ?? opts.columns.length > 6;
  const body: ContentTable['table']['body'] = [
    opts.columns.map((c) => ({ text: c.header, style: 'th', alignment: alignOf(c.format) })),
    ...opts.rows.map((r) =>
      opts.columns.map((c) => ({ text: fmt(r[c.key], c.format), alignment: alignOf(c.format) })),
    ),
  ];
  if (opts.totals && opts.rows.length > 0) {
    body.push(
      opts.columns.map((c, i) => {
        if (i === 0) return { text: 'Tổng cộng', bold: true };
        if (!['money', 'number', 'decimal'].includes(c.format ?? '')) return { text: '' };
        const total = opts.rows.reduce((s, r) => s + (Number(r[c.key]) || 0), 0);
        return { text: fmt(total, c.format), bold: true, alignment: 'right' as Alignment };
      }),
    );
  }
  const content: Content[] = [
    ...(opts.header ? [{ text: opts.header, style: 'small', margin: [0, 0, 0, 4] as [number, number, number, number] }] : []),
    { text: opts.title, style: 'title' },
    ...(opts.subtitle ? [{ text: opts.subtitle, style: 'subtitle' }] : []),
    {
      table: {
        headerRows: 1,
        widths: opts.columns.map((c) => c.width ?? (isNumeric(c.format) ? 'auto' : '*')),
        body,
      },
      layout: {
        fillColor: (rowIndex: number) => (rowIndex === 0 ? '#4f46e5' : rowIndex % 2 === 0 ? '#f5f7fb' : null),
        hLineColor: () => '#dddddd',
        vLineColor: () => '#dddddd',
        hLineWidth: () => 0.5,
        vLineWidth: () => 0.5,
      },
      margin: [0, 8, 0, 0],
    },
  ];
  return buildPdf({
    pageOrientation: landscape ? 'landscape' : 'portrait',
    content,
    footer: (current: number, total: number) => ({
      columns: [
        { text: `Xuất lúc ${new Date().toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}`, style: 'small', margin: [36, 0, 0, 0] },
        { text: `Trang ${current}/${total}`, alignment: 'right', style: 'small', margin: [0, 0, 36, 0] },
      ],
    }),
    styles: {
      title: { fontSize: 14, bold: true },
      subtitle: { fontSize: 9, italics: true, color: '#666666', margin: [0, 2, 0, 0] },
      th: { bold: true, color: '#ffffff' },
      small: { fontSize: 8, color: '#666666' },
    },
  });
}

/** Tra file PDF ve trinh duyet; inline = mo truc tiep trong tab */
export function pdfResponse(buffer: Buffer, filename: string, inline = false): Response {
  return new Response(new Uint8Array(buffer), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(filename)}`,
    },
  });
}
