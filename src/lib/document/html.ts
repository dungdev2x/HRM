/**
 * Bo phan tich & loc HTML cho mau van ban (khong can DOM, chay duoc ca server va client).
 * Chi giu cac the trong danh sach cho phep; thuoc tinh duy nhat duoc giu la text-align.
 * Cay ket qua (DocNode) dung chung cho: xuat lai HTML sach, chuyen sang Word (.docx) va PDF.
 */

export type TextAlign = 'left' | 'center' | 'right' | 'justify';

export interface DocTextNode {
  type: 'text';
  text: string;
}

export interface DocElementNode {
  type: 'element';
  tag: AllowedTag;
  align: TextAlign | null;
  children: DocNode[];
}

export type DocNode = DocTextNode | DocElementNode;

export const ALLOWED_TAGS = [
  'b', 'strong', 'i', 'em', 'u', 'span', 'br',
  'p', 'h1', 'h2', 'h3', 'ul', 'ol', 'li',
  'table', 'tr', 'td', 'th',
] as const;
export type AllowedTag = (typeof ALLOWED_TAGS)[number];

/** The bo qua (chi lay noi dung ben trong) */
const TRANSPARENT_TAGS = new Set(['thead', 'tbody', 'tfoot', 'div', 'section', 'article', 'font', 'small', 'big', 'sup', 'sub', 'a', 'label']);
/** The bi xoa ca noi dung */
const DROP_WITH_CONTENT = new Set(['script', 'style', 'iframe', 'object', 'embed', 'noscript', 'template', 'svg', 'math', 'head', 'title']);
const VOID_TAGS = new Set(['br', 'img', 'hr', 'input', 'meta', 'link', 'col', 'wbr']);
const BLOCK_TAGS = new Set<AllowedTag>(['p', 'h1', 'h2', 'h3', 'ul', 'ol', 'li', 'table', 'tr', 'td', 'th']);

const isAllowed = (tag: string): tag is AllowedTag => (ALLOWED_TAGS as readonly string[]).includes(tag);

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

export function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function parseAlign(attrs: string): TextAlign | null {
  const style = /style\s*=\s*("([^"]*)"|'([^']*)')/i.exec(attrs);
  const value = style ? (style[2] ?? style[3] ?? '') : '';
  const m = /text-align\s*:\s*(left|center|right|justify)/i.exec(value);
  if (m) return m[1].toLowerCase() as TextAlign;
  const alignAttr = /\balign\s*=\s*["']?(left|center|right|justify)/i.exec(attrs);
  return alignAttr ? (alignAttr[1].toLowerCase() as TextAlign) : null;
}

/** Phan tich HTML thanh cay DocNode da loc */
export function parseHtml(html: string): DocNode[] {
  const root: DocElementNode = { type: 'element', tag: 'span', align: null, children: [] };
  const stack: DocElementNode[] = [root];
  const tokenRe = /<!--[\s\S]*?-->|<\/?([a-zA-Z][a-zA-Z0-9]*)([^>]*)>|[^<]+|</g;
  let dropDepth = 0;
  let dropTag = '';
  let m: RegExpExecArray | null;
  while ((m = tokenRe.exec(html))) {
    const token = m[0];
    if (token.startsWith('<!--')) continue;
    const tagName = m[1]?.toLowerCase();
    if (!tagName) {
      if (dropDepth === 0) {
        const text = decodeEntities(token === '<' ? '<' : token);
        if (text) stack[stack.length - 1].children.push({ type: 'text', text });
      }
      continue;
    }
    const closing = token.startsWith('</');
    if (dropDepth > 0) {
      if (tagName === dropTag) dropDepth += closing ? -1 : 1;
      continue;
    }
    if (DROP_WITH_CONTENT.has(tagName)) {
      if (!closing && !token.endsWith('/>')) {
        dropDepth = 1;
        dropTag = tagName;
      }
      continue;
    }
    if (TRANSPARENT_TAGS.has(tagName) || (!isAllowed(tagName) && !VOID_TAGS.has(tagName))) {
      continue;
    }
    if (!isAllowed(tagName)) continue; // void khong cho phep (img, hr...)
    if (tagName === 'br') {
      if (!closing) stack[stack.length - 1].children.push({ type: 'element', tag: 'br', align: null, children: [] });
      continue;
    }
    if (closing) {
      // Dong toi the mo gan nhat cung ten (bo qua the dong lac)
      for (let i = stack.length - 1; i > 0; i--) {
        if (stack[i].tag === tagName) {
          stack.length = i;
          break;
        }
      }
      continue;
    }
    // Mo the block moi trong <p> thi dong <p> (HTML tu dong dong)
    if (BLOCK_TAGS.has(tagName) && stack[stack.length - 1].tag === 'p') stack.pop();
    if (tagName === 'li') {
      const idx = findLast(stack, 'li');
      if (idx > 0 && !stack.slice(idx + 1).some((n) => n.tag === 'ul' || n.tag === 'ol')) stack.length = idx;
    }
    if (tagName === 'td' || tagName === 'th') {
      const idx = Math.max(findLast(stack, 'td'), findLast(stack, 'th'));
      if (idx > 0 && idx > findLast(stack, 'tr')) stack.length = idx;
    }
    if (tagName === 'tr') {
      const idx = findLast(stack, 'tr');
      if (idx > 0 && idx > findLast(stack, 'table')) stack.length = idx;
    }
    const node: DocElementNode = { type: 'element', tag: tagName, align: parseAlign(m[2] ?? ''), children: [] };
    stack[stack.length - 1].children.push(node);
    stack.push(node);
  }
  return root.children;
}

function findLast(stack: DocElementNode[], tag: AllowedTag): number {
  for (let i = stack.length - 1; i > 0; i--) if (stack[i].tag === tag) return i;
  return -1;
}

/** Xuat cay thanh HTML sach */
export function serializeNodes(nodes: DocNode[]): string {
  return nodes
    .map((n) => {
      if (n.type === 'text') return escapeHtml(n.text);
      if (n.tag === 'br') return '<br>';
      const style = n.align ? ` style="text-align:${n.align}"` : '';
      return `<${n.tag}${style}>${serializeNodes(n.children)}</${n.tag}>`;
    })
    .join('');
}

/** Loc HTML theo danh sach the cho phep (an toan de hien thi bang dangerouslySetInnerHTML) */
export function sanitizeHtml(html: string): string {
  return serializeNodes(parseHtml(html));
}

/** Lay van ban thuan (vd de tim kiem / tom tat) */
export function nodesToPlainText(nodes: DocNode[]): string {
  return nodes
    .map((n) => (n.type === 'text' ? n.text : n.tag === 'br' ? '\n' : nodesToPlainText(n.children) + (BLOCK_TAGS.has(n.tag) ? '\n' : '')))
    .join('');
}

export function isBlock(tag: AllowedTag): boolean {
  return BLOCK_TAGS.has(tag);
}
