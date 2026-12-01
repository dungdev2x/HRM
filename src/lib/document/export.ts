import 'server-only';
import {
  AlignmentType,
  Document,
  HeadingLevel,
  ImageRun,
  LevelFormat,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
  type IRunOptions,
} from 'docx';
import type { Alignment, Content, ContentText, TableCell as PdfTableCell } from 'pdfmake/interfaces';
import { buildPdf } from '@/lib/export/pdf';
import { parseHtml, type DocElementNode, type DocNode, type TextAlign } from './html';

/**
 * Chuyen cay DocNode (tu HTML mau van ban) sang Word (.docx) va PDF.
 * Ho tro: doan van, tieu de h1-h3, dam/nghieng/gach chan, danh sach, bang don gian, can le.
 */

export interface SignatureBlock {
  signerName: string;
  signedAt: string;
  /** data URL PNG */
  image: string | null;
  hash: string | null;
}

interface InlineStyle {
  bold?: boolean;
  italics?: boolean;
  underline?: boolean;
}

interface InlineRun {
  text: string;
  style: InlineStyle;
  lineBreak?: boolean;
}

/** Gom noi dung inline cua 1 khoi thanh cac run co dinh dang */
function collectRuns(nodes: DocNode[], style: InlineStyle = {}): InlineRun[] {
  const out: InlineRun[] = [];
  for (const n of nodes) {
    if (n.type === 'text') {
      const text = n.text.replace(/\s+/g, ' ');
      if (text) out.push({ text, style });
      continue;
    }
    if (n.tag === 'br') {
      out.push({ text: '', style, lineBreak: true });
      continue;
    }
    const next: InlineStyle = { ...style };
    if (n.tag === 'b' || n.tag === 'strong' || n.tag === 'th') next.bold = true;
    if (n.tag === 'i' || n.tag === 'em') next.italics = true;
    if (n.tag === 'u') next.underline = true;
    out.push(...collectRuns(n.children, next));
  }
  return out;
}

/** Khoi noi dung chung cho ca docx va pdf */
type Block =
  | { kind: 'paragraph'; heading: 0 | 1 | 2 | 3; align: TextAlign | null; runs: InlineRun[] }
  | { kind: 'list'; ordered: boolean; items: InlineRun[][] }
  | { kind: 'table'; rows: { header: boolean; cells: { runs: InlineRun[]; align: TextAlign | null }[] }[] };

function trimRuns(runs: InlineRun[]): InlineRun[] {
  const copy = runs.map((r) => ({ ...r }));
  if (copy.length && !copy[0].lineBreak) copy[0].text = copy[0].text.replace(/^\s+/, '');
  const last = copy[copy.length - 1];
  if (last && !last.lineBreak) last.text = last.text.replace(/\s+$/, '');
  return copy.filter((r) => r.lineBreak || r.text);
}

function toBlocks(nodes: DocNode[]): Block[] {
  const blocks: Block[] = [];
  let inline: DocNode[] = [];
  const flushInline = (): void => {
    const runs = trimRuns(collectRuns(inline));
    if (runs.length) blocks.push({ kind: 'paragraph', heading: 0, align: null, runs });
    inline = [];
  };
  for (const n of nodes) {
    if (n.type === 'text' || !['p', 'h1', 'h2', 'h3', 'ul', 'ol', 'table', 'li', 'tr', 'td', 'th'].includes(n.tag)) {
      inline.push(n);
      continue;
    }
    flushInline();
    const el = n as DocElementNode;
    if (el.tag === 'p' || el.tag === 'h1' || el.tag === 'h2' || el.tag === 'h3' || el.tag === 'li' || el.tag === 'td' || el.tag === 'th') {
      const heading = el.tag === 'h1' ? 1 : el.tag === 'h2' ? 2 : el.tag === 'h3' ? 3 : 0;
      blocks.push({ kind: 'paragraph', heading, align: el.align, runs: trimRuns(collectRuns(el.children)) });
    } else if (el.tag === 'ul' || el.tag === 'ol') {
      const items = el.children
        .filter((c): c is DocElementNode => c.type === 'element' && c.tag === 'li')
        .map((li) => trimRuns(collectRuns(li.children)));
      blocks.push({ kind: 'list', ordered: el.tag === 'ol', items });
    } else if (el.tag === 'table' || el.tag === 'tr') {
      const trs = el.tag === 'tr' ? [el] : el.children.filter((c): c is DocElementNode => c.type === 'element' && c.tag === 'tr');
      const rows = trs.map((tr) => {
        const cells = tr.children.filter((c): c is DocElementNode => c.type === 'element' && (c.tag === 'td' || c.tag === 'th'));
        return {
          header: cells.length > 0 && cells.every((c) => c.tag === 'th'),
          cells: cells.map((c) => ({ runs: trimRuns(collectRuns(c.children, c.tag === 'th' ? { bold: true } : {})), align: c.align })),
        };
      });
      if (rows.length) blocks.push({ kind: 'table', rows });
    }
  }
  flushInline();
  return blocks;
}

// ---------------------------------------------------------------- DOCX

const DOCX_ALIGN: Record<TextAlign, (typeof AlignmentType)[keyof typeof AlignmentType]> = {
  left: AlignmentType.LEFT,
  center: AlignmentType.CENTER,
  right: AlignmentType.RIGHT,
  justify: AlignmentType.JUSTIFIED,
};

function docxRuns(runs: InlineRun[], extra: Partial<IRunOptions> = {}): TextRun[] {
  return runs.map(
    (r) =>
      new TextRun({
        text: r.text,
        bold: r.style.bold,
        italics: r.style.italics,
        underline: r.style.underline ? {} : undefined,
        break: r.lineBreak ? 1 : undefined,
        font: 'Times New Roman',
        size: 26,
        ...extra,
      }),
  );
}

function dataUrlToBuffer(dataUrl: string): Buffer | null {
  const m = /^data:image\/png;base64,(.+)$/.exec(dataUrl);
  return m ? Buffer.from(m[1], 'base64') : null;
}

export async function htmlToDocx(html: string, title: string, signature?: SignatureBlock | null): Promise<Buffer> {
  const blocks = toBlocks(parseHtml(html));
  const children: (Paragraph | Table)[] = [];
  for (const b of blocks) {
    if (b.kind === 'paragraph') {
      children.push(
        new Paragraph({
          heading: b.heading === 1 ? HeadingLevel.HEADING_1 : b.heading === 2 ? HeadingLevel.HEADING_2 : b.heading === 3 ? HeadingLevel.HEADING_3 : undefined,
          alignment: b.align ? DOCX_ALIGN[b.align] : undefined,
          spacing: { after: 120 },
          children: docxRuns(b.runs, b.heading ? { bold: true, size: b.heading === 1 ? 32 : b.heading === 2 ? 28 : 26 } : {}),
        }),
      );
    } else if (b.kind === 'list') {
      b.items.forEach((item) =>
        children.push(
          new Paragraph({
            numbering: { reference: b.ordered ? 'hrm-ordered' : 'hrm-bullet', level: 0 },
            spacing: { after: 60 },
            children: docxRuns(item),
          }),
        ),
      );
    } else {
      const colCount = Math.max(...b.rows.map((r) => r.cells.length), 1);
      children.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: b.rows.map(
            (r) =>
              new TableRow({
                tableHeader: r.header,
                children: Array.from({ length: colCount }, (_, i) => {
                  const cell = r.cells[i];
                  return new TableCell({
                    width: { size: Math.floor(100 / colCount), type: WidthType.PERCENTAGE },
                    children: [
                      new Paragraph({
                        alignment: cell?.align ? DOCX_ALIGN[cell.align] : undefined,
                        children: docxRuns(cell?.runs ?? []),
                      }),
                    ],
                  });
                }),
              }),
          ),
        }),
      );
    }
  }

  if (signature) {
    children.push(new Paragraph({ spacing: { before: 400 }, alignment: AlignmentType.RIGHT, children: docxRuns([{ text: 'NGƯỜI LAO ĐỘNG', style: { bold: true } }]) }));
    const img = signature.image ? dataUrlToBuffer(signature.image) : null;
    if (img) {
      children.push(
        new Paragraph({
          alignment: AlignmentType.RIGHT,
          children: [new ImageRun({ type: 'png', data: img, transformation: { width: 180, height: 70 } })],
        }),
      );
    }
    children.push(
      new Paragraph({ alignment: AlignmentType.RIGHT, children: docxRuns([{ text: signature.signerName, style: { bold: true } }]) }),
      new Paragraph({
        alignment: AlignmentType.RIGHT,
        children: docxRuns([{ text: `Ký điện tử nội bộ lúc ${signature.signedAt}`, style: { italics: true } }], { size: 18 }),
      }),
    );
    if (signature.hash) {
      children.push(
        new Paragraph({
          alignment: AlignmentType.RIGHT,
          children: docxRuns([{ text: `Mã xác thực (SHA-256): ${signature.hash}`, style: { italics: true } }], { size: 14 }),
        }),
      );
    }
  }

  const doc = new Document({
    title,
    creator: 'HRM System',
    numbering: {
      config: [
        { reference: 'hrm-bullet', levels: [{ level: 0, format: LevelFormat.BULLET, text: '•', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 720, hanging: 360 } } } }] },
        { reference: 'hrm-ordered', levels: [{ level: 0, format: LevelFormat.DECIMAL, text: '%1.', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 720, hanging: 360 } } } }] },
      ],
    },
    styles: { default: { document: { run: { font: 'Times New Roman', size: 26 } } } },
    sections: [{ properties: { page: { margin: { top: 1134, bottom: 1134, left: 1418, right: 1134 } } }, children }],
  });
  return Packer.toBuffer(doc);
}

// ---------------------------------------------------------------- PDF

function pdfRuns(runs: InlineRun[]): ContentText[] {
  return runs.map((r) => ({
    text: r.lineBreak ? '\n' : r.text,
    bold: r.style.bold,
    italics: r.style.italics,
    decoration: r.style.underline ? 'underline' : undefined,
  }));
}

const pdfAlign = (a: TextAlign | null): Alignment | undefined => (a ? a : undefined);

export async function htmlToPdf(html: string, title: string, signature?: SignatureBlock | null): Promise<Buffer> {
  const blocks = toBlocks(parseHtml(html));
  const content: Content[] = [];
  for (const b of blocks) {
    if (b.kind === 'paragraph') {
      content.push({
        text: pdfRuns(b.runs),
        alignment: pdfAlign(b.align),
        fontSize: b.heading === 1 ? 16 : b.heading === 2 ? 14 : b.heading === 3 ? 12.5 : 11,
        bold: b.heading > 0 ? true : undefined,
        margin: [0, 0, 0, 6],
      });
    } else if (b.kind === 'list') {
      const items = b.items.map((i) => ({ text: pdfRuns(i) }));
      content.push(b.ordered ? { ol: items, margin: [0, 0, 0, 6], fontSize: 11 } : { ul: items, margin: [0, 0, 0, 6], fontSize: 11 });
    } else {
      const colCount = Math.max(...b.rows.map((r) => r.cells.length), 1);
      const body: PdfTableCell[][] = b.rows.map((r) =>
        Array.from({ length: colCount }, (_, i): PdfTableCell => {
          const cell = r.cells[i];
          return { text: pdfRuns(cell?.runs ?? []), alignment: pdfAlign(cell?.align ?? null), fontSize: 10.5 };
        }),
      );
      content.push({ table: { widths: Array.from({ length: colCount }, () => '*'), body }, margin: [0, 2, 0, 8] });
    }
  }
  if (signature) {
    content.push({ text: 'NGƯỜI LAO ĐỘNG', bold: true, alignment: 'right', margin: [0, 24, 0, 4], fontSize: 11 });
    if (signature.image && signature.image.startsWith('data:image/png;base64,')) {
      content.push({ image: signature.image, width: 150, alignment: 'right' });
    }
    content.push(
      { text: signature.signerName, bold: true, alignment: 'right', fontSize: 11 },
      { text: `Ký điện tử nội bộ lúc ${signature.signedAt}`, italics: true, alignment: 'right', fontSize: 8, color: '#555555' },
    );
    if (signature.hash) content.push({ text: `Mã xác thực (SHA-256): ${signature.hash}`, alignment: 'right', fontSize: 7, color: '#777777' });
  }
  return buildPdf({ info: { title }, pageMargins: [56, 48, 48, 48], content, defaultStyle: { font: 'Roboto', fontSize: 11, lineHeight: 1.25 } });
}
