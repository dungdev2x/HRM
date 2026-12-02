/**
 * Buoc 1 - Phan tich tu vung (lexer / tokenizer).
 *
 * Doc chuoi cong thuc tu trai sang phai, gom ky tu thanh cac "token":
 *   LUONG_CB * NGAY_CONG / 22   ->   [IDENT LUONG_CB] [OP *] [IDENT NGAY_CONG] [OP /] [NUMBER 22] [EOF]
 *
 * Quy uoc:
 * - So: 123, 1.5, .5, 1e6, 1_000_000 (dau _ de doc so lon cho de)
 * - Ten (bien / ham / thanh phan): chu cai Latin khong dau, so, dau _ ; khong phan biet hoa thuong
 *   (tu dong chuyen thanh chu IN HOA)
 * - Tu khoa logic: AND, OR, NOT, TRUE, FALSE
 * - Toan tu: + - * / % ^ ; so sanh = == <> != < <= > >= ; dau ngoac ( ) ; dau phay ,
 * - Ghi chu: phan sau '//' den het dong bi bo qua
 */
import { FormulaError } from './errors';

export type TokenType = 'number' | 'identifier' | 'keyword' | 'operator' | 'lparen' | 'rparen' | 'comma' | 'eof';

export const KEYWORDS = ['AND', 'OR', 'NOT', 'TRUE', 'FALSE'] as const;
export type Keyword = (typeof KEYWORDS)[number];

export interface Token {
  type: TokenType;
  /** Gia tri chuan hoa: ten IN HOA, toan tu chuan ('==' -> '=', '!=' -> '<>') */
  value: string;
  /** Gia tri so (chi voi token number) */
  number?: number;
  start: number;
  end: number;
}

/** Toan tu 2 ky tu duoc thu truoc toan tu 1 ky tu */
const TWO_CHAR_OPS: Record<string, string> = { '<=': '<=', '>=': '>=', '<>': '<>', '!=': '<>', '==': '=' };
const ONE_CHAR_OPS = new Set(['+', '-', '*', '/', '%', '^', '=', '<', '>']);

const isDigit = (c: string): boolean => c >= '0' && c <= '9';
const isIdentStart = (c: string): boolean => (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || c === '_';
const isIdentPart = (c: string): boolean => isIdentStart(c) || isDigit(c);

export function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  const n = source.length;

  while (i < n) {
    const c = source[i];

    // Khoang trang, xuong dong
    if (c === ' ' || c === '\t' || c === '\n' || c === '\r') {
      i++;
      continue;
    }
    // Ghi chu "// ..." den het dong
    if (c === '/' && source[i + 1] === '/') {
      while (i < n && source[i] !== '\n') i++;
      continue;
    }

    const start = i;

    // So: phan nguyen, phan thap phan, so mu
    if (isDigit(c) || (c === '.' && isDigit(source[i + 1] ?? ''))) {
      while (i < n && (isDigit(source[i]) || source[i] === '_')) i++;
      if (source[i] === '.') {
        i++;
        while (i < n && (isDigit(source[i]) || source[i] === '_')) i++;
      }
      if ((source[i] === 'e' || source[i] === 'E') && (isDigit(source[i + 1] ?? '') || /[+-]/.test(source[i + 1] ?? ''))) {
        i += 2;
        while (i < n && isDigit(source[i])) i++;
      }
      const raw = source.slice(start, i);
      if (raw.endsWith('_') || raw.includes('__') || raw.includes('_.') || raw.includes('._')) {
        throw new FormulaError(`Số "${raw}" không hợp lệ: dấu "_" chỉ dùng để ngăn cách giữa các chữ số`, start, i);
      }
      const value = Number(raw.replace(/_/g, ''));
      if (!Number.isFinite(value)) throw new FormulaError(`Số "${raw}" không hợp lệ`, start, i);
      if (i < n && isIdentStart(source[i])) {
        throw new FormulaError(`Số "${raw}" dính liền với chữ "${source[i]}" — thiếu toán tử ở giữa?`, start, i + 1);
      }
      tokens.push({ type: 'number', value: raw, number: value, start, end: i });
      continue;
    }

    // Ten: bien, ham, thanh phan, tu khoa
    if (isIdentStart(c)) {
      while (i < n && isIdentPart(source[i])) i++;
      const name = source.slice(start, i).toUpperCase();
      const type: TokenType = (KEYWORDS as readonly string[]).includes(name) ? 'keyword' : 'identifier';
      tokens.push({ type, value: name, start, end: i });
      continue;
    }

    // Toan tu 2 ky tu
    const two = source.slice(i, i + 2);
    if (TWO_CHAR_OPS[two]) {
      tokens.push({ type: 'operator', value: TWO_CHAR_OPS[two], start, end: i + 2 });
      i += 2;
      continue;
    }
    if (ONE_CHAR_OPS.has(c)) {
      tokens.push({ type: 'operator', value: c, start, end: i + 1 });
      i++;
      continue;
    }
    if (c === '(' || c === ')' || c === ',') {
      tokens.push({ type: c === '(' ? 'lparen' : c === ')' ? 'rparen' : 'comma', value: c, start, end: i + 1 });
      i++;
      continue;
    }

    // Ky tu khong hop le: goi y cu the cho cac truong hop hay gap
    if (c === ';') throw new FormulaError('Dùng dấu phẩy "," để ngăn cách tham số, không dùng dấu chấm phẩy ";"', start, start + 1);
    if (c === '"' || c === "'") throw new FormulaError('Công thức chỉ làm việc với số, không hỗ trợ chuỗi ký tự', start, start + 1);
    if (c === '&' || c === '|') throw new FormulaError(`Dùng từ khóa AND / OR thay cho "${c}"`, start, start + 1);
    if (c === '!') throw new FormulaError('Dùng từ khóa NOT thay cho "!" (hoặc "<>" cho phép so sánh khác)', start, start + 1);
    if (c.charCodeAt(0) > 127) {
      throw new FormulaError(`Ký tự "${c}" không hợp lệ — tên biến chỉ gồm chữ không dấu, chữ số và dấu "_"`, start, start + 1);
    }
    throw new FormulaError(`Ký tự "${c}" không hợp lệ`, start, start + 1);
  }

  tokens.push({ type: 'eof', value: '', start: n, end: n });
  return tokens;
}
