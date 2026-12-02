/**
 * Buoc 2 - Phan tich cu phap (parser) theo giai thuat Pratt (top-down operator precedence).
 *
 * Y tuong: moi toan tu co mot "luc lien ket" (binding power). Ham parseExpression(minBp) doc
 * mot toan hang, sau do chung nao toan tu tiep theo co luc lien ket lon hon minBp thi con
 * "hut" toan hang ben phai vao. Nho vay A + B * C duoc hieu la A + (B * C).
 *
 * Bang uu tien (thap -> cao):
 *   OR                                  10   ket hop trai
 *   AND                                 20   ket hop trai
 *   NOT (tien to)                       25
 *   = <> < <= > >=                      30   khong cho phep noi tiep (A < B < C la loi)
 *   + -                                 40   ket hop trai
 *   * / %                               50   ket hop trai
 *   - + (dau am / duong tien to)        55
 *   ^ (luy thua)                        60   ket hop PHAI: 2^3^2 = 2^(3^2); -2^2 = -(2^2) = -4
 *
 * Ham duoc kiem tra ten va so tham so ngay khi phan tich de bao loi som, dung vi tri.
 */
import type { BinaryOperator, FormulaNode } from './ast';
import { FormulaError } from './errors';
import { FUNCTIONS } from './functions';
import { tokenize, type Token } from './tokenizer';

/** Gioi han de tranh cong thuc qua dai / long nhau qua sau */
export const MAX_FORMULA_LENGTH = 2000;
const MAX_DEPTH = 64;

interface InfixInfo {
  lbp: number;
  rbp: number;
  comparison?: boolean;
}

const INFIX: Record<string, InfixInfo> = {
  OR: { lbp: 10, rbp: 11 },
  AND: { lbp: 20, rbp: 21 },
  '=': { lbp: 30, rbp: 31, comparison: true },
  '<>': { lbp: 30, rbp: 31, comparison: true },
  '<': { lbp: 30, rbp: 31, comparison: true },
  '<=': { lbp: 30, rbp: 31, comparison: true },
  '>': { lbp: 30, rbp: 31, comparison: true },
  '>=': { lbp: 30, rbp: 31, comparison: true },
  '+': { lbp: 40, rbp: 41 },
  '-': { lbp: 40, rbp: 41 },
  '*': { lbp: 50, rbp: 51 },
  '/': { lbp: 50, rbp: 51 },
  '%': { lbp: 50, rbp: 51 },
  '^': { lbp: 60, rbp: 59 }, // rbp < lbp -> ket hop phai
};
const NOT_BP = 25;
const UNARY_SIGN_BP = 55;

/** Mo ta token cho thong bao loi */
function describe(t: Token): string {
  switch (t.type) {
    case 'eof':
      return 'cuối công thức';
    case 'number':
      return `số ${t.value}`;
    case 'identifier':
      return `"${t.value}"`;
    default:
      return `"${t.value}"`;
  }
}

class Parser {
  private pos = 0;
  private depth = 0;

  constructor(private readonly tokens: Token[]) {}

  private peek(): Token {
    return this.tokens[this.pos];
  }

  private next(): Token {
    return this.tokens[this.pos++];
  }

  parse(): FormulaNode {
    if (this.peek().type === 'eof') throw new FormulaError('Công thức đang trống', 0, 0);
    const node = this.parseExpression(0);
    const t = this.peek();
    if (t.type !== 'eof') {
      if (t.type === 'rparen') throw new FormulaError('Thừa dấu đóng ngoặc ")"', t.start, t.end);
      throw new FormulaError(`Thiếu toán tử trước ${describe(t)}`, t.start, t.end);
    }
    return node;
  }

  private parseExpression(minBp: number): FormulaNode {
    if (++this.depth > MAX_DEPTH) {
      const t = this.peek();
      throw new FormulaError('Công thức lồng nhau quá sâu', t.start, t.end);
    }
    let left = this.parsePrefix();

    for (;;) {
      const t = this.peek();
      const key = t.type === 'operator' || (t.type === 'keyword' && (t.value === 'AND' || t.value === 'OR')) ? t.value : null;
      if (key === null) break;
      const info = INFIX[key];
      if (!info || info.lbp <= minBp) break;
      this.next();
      const right = this.parseExpression(info.rbp);
      // Khong cho phep so sanh noi tiep: A < B < C
      if (info.comparison) {
        const after = this.peek();
        if (after.type === 'operator' && INFIX[after.value]?.comparison) {
          throw new FormulaError('Không thể so sánh liên tiếp — hãy tách thành hai điều kiện và nối bằng AND', after.start, after.end);
        }
      }
      left = {
        type: 'binary',
        operator: key as BinaryOperator,
        left,
        right,
        start: left.start,
        end: right.end,
        opStart: t.start,
        opEnd: t.end,
      };
    }
    this.depth--;
    return left;
  }

  /** Doc mot toan hang: so, ten, loi goi ham, (bieu thuc), dau am/duong, NOT */
  private parsePrefix(): FormulaNode {
    const t = this.next();
    switch (t.type) {
      case 'number':
        return { type: 'number', value: t.number ?? 0, start: t.start, end: t.end };

      case 'keyword':
        if (t.value === 'TRUE' || t.value === 'FALSE') {
          return { type: 'number', value: t.value === 'TRUE' ? 1 : 0, start: t.start, end: t.end };
        }
        if (t.value === 'NOT') {
          const operand = this.parseExpression(NOT_BP);
          return { type: 'unary', operator: 'NOT', operand, start: t.start, end: operand.end };
        }
        throw new FormulaError(`Thiếu giá trị ở bên trái từ khóa ${t.value}`, t.start, t.end);

      case 'operator':
        if (t.value === '-' || t.value === '+') {
          const operand = this.parseExpression(UNARY_SIGN_BP);
          return { type: 'unary', operator: t.value, operand, start: t.start, end: operand.end };
        }
        throw new FormulaError(`Thiếu giá trị ở bên trái toán tử "${t.value}"`, t.start, t.end);

      case 'lparen': {
        if (this.peek().type === 'rparen') {
          const r = this.peek();
          throw new FormulaError('Cặp ngoặc rỗng "()"', t.start, r.end);
        }
        const inner = this.parseExpression(0);
        const close = this.next();
        if (close.type !== 'rparen') {
          throw new FormulaError(`Thiếu dấu đóng ngoặc ")" cho dấu mở ngoặc ở cột ${t.start + 1}`, t.start, t.end);
        }
        // Giu nguyen nut ben trong nhung mo rong vi tri de bao gom ca ngoac
        return { ...inner, start: t.start, end: close.end };
      }

      case 'identifier':
        if (this.peek().type === 'lparen') return this.parseCall(t);
        return { type: 'identifier', name: t.value, start: t.start, end: t.end };

      case 'rparen':
        throw new FormulaError('Thiếu giá trị trước dấu đóng ngoặc ")"', t.start, t.end);
      case 'comma':
        throw new FormulaError('Dấu phẩy "," chỉ dùng để ngăn cách tham số của hàm', t.start, t.end);
      case 'eof':
        throw new FormulaError('Công thức kết thúc đột ngột — còn thiếu giá trị', t.start, t.end);
    }
  }

  private parseCall(nameToken: Token): FormulaNode {
    const open = this.next(); // '('
    const args: FormulaNode[] = [];
    if (this.peek().type !== 'rparen') {
      for (;;) {
        if (this.peek().type === 'comma' || this.peek().type === 'rparen') {
          const t = this.peek();
          throw new FormulaError(`Thiếu tham số thứ ${args.length + 1} của hàm ${nameToken.value}`, t.start, t.end);
        }
        args.push(this.parseExpression(0));
        if (this.peek().type === 'comma') {
          this.next();
          continue;
        }
        break;
      }
    }
    const close = this.next();
    if (close.type !== 'rparen') {
      throw new FormulaError(
        close.type === 'eof'
          ? `Thiếu dấu đóng ngoặc ")" của hàm ${nameToken.value}`
          : `Thiếu dấu phẩy "," hoặc ")" trước ${describe(close)}`,
        close.type === 'eof' ? open.start : close.start,
        close.type === 'eof' ? open.end : close.end,
      );
    }

    // Kiem tra ten ham va so tham so
    const fn = FUNCTIONS[nameToken.value];
    if (!fn) throw new FormulaError(`Hàm "${nameToken.value}" không tồn tại`, nameToken.start, nameToken.end, 'reference');
    const count = args.length;
    if (count < fn.minArgs || count > fn.maxArgs) {
      const expected =
        fn.minArgs === fn.maxArgs
          ? `${fn.minArgs}`
          : fn.maxArgs === Infinity
            ? `ít nhất ${fn.minArgs}`
            : `từ ${fn.minArgs} đến ${fn.maxArgs}`;
      throw new FormulaError(`Hàm ${fn.name} cần ${expected} tham số, nhưng nhận ${count}`, nameToken.start, close.end);
    }
    return { type: 'call', name: fn.name, nameEnd: nameToken.end, args, start: nameToken.start, end: close.end };
  }
}

/** Phan tich chuoi cong thuc thanh AST; nem FormulaError (co vi tri) neu sai cu phap */
export function parseFormula(source: string): FormulaNode {
  if (source.length > MAX_FORMULA_LENGTH) {
    throw new FormulaError(`Công thức quá dài (tối đa ${MAX_FORMULA_LENGTH} ký tự)`, MAX_FORMULA_LENGTH, source.length);
  }
  return new Parser(tokenize(source)).parse();
}
