/**
 * Buoc 3 - Tinh gia tri AST (tree-walking interpreter).
 *
 * - Moi gia tri la so thuc. Ket qua so sanh / logic la 1 (dung) hoac 0 (sai); moi so khac 0 deu la "dung".
 * - AND / OR danh gia ngan mach (short-circuit): A AND B khong tinh B neu A sai.
 * - Chia (hoac chia lay du) cho 0 -> loi co vi tri cua toan tu, KHONG tra ve Infinity/NaN am tham.
 * - Phep so sanh bang (=, <>) co dung sai 1e-9 de khong bi anh huong boi sai so dau phay dong.
 * - Bien chua co gia tri -> loi "reference" tai vi tri cua ten bien.
 */
import type { FormulaNode } from './ast';
import { FormulaError } from './errors';
import { FUNCTIONS } from './functions';

/** Bang tra gia tri bien: tra ve undefined neu khong ton tai */
export type VariableResolver = (name: string) => number | undefined;

export function toResolver(values: Record<string, number> | Map<string, number>): VariableResolver {
  if (values instanceof Map) return (name) => values.get(name);
  return (name) => (Object.prototype.hasOwnProperty.call(values, name) ? values[name] : undefined);
}

const bool = (b: boolean): number => (b ? 1 : 0);

/** So sanh bang co dung sai tuong doi (tranh 0.1 + 0.2 <> 0.3 do sai so dau phay dong) */
const nearlyEqual = (a: number, b: number): boolean => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));

function checkFinite(value: number, node: FormulaNode): number {
  if (!Number.isFinite(value)) {
    throw new FormulaError('Kết quả không xác định (vô cực hoặc không phải số)', node.start, node.end, 'runtime');
  }
  return value;
}

export function evaluate(node: FormulaNode, resolve: VariableResolver): number {
  switch (node.type) {
    case 'number':
      return node.value;

    case 'identifier': {
      const v = resolve(node.name);
      if (v === undefined) throw new FormulaError(`Biến "${node.name}" không tồn tại`, node.start, node.end, 'reference');
      return v;
    }

    case 'unary': {
      const v = evaluate(node.operand, resolve);
      if (node.operator === 'NOT') return bool(v === 0);
      return node.operator === '-' ? -v : v;
    }

    case 'binary': {
      // Ngan mach cho AND / OR
      if (node.operator === 'AND') return bool(evaluate(node.left, resolve) !== 0 && evaluate(node.right, resolve) !== 0);
      if (node.operator === 'OR') return bool(evaluate(node.left, resolve) !== 0 || evaluate(node.right, resolve) !== 0);

      const a = evaluate(node.left, resolve);
      const b = evaluate(node.right, resolve);
      switch (node.operator) {
        case '+':
          return a + b;
        case '-':
          return a - b;
        case '*':
          return a * b;
        case '/':
        case '%':
          if (b === 0) {
            throw new FormulaError(
              node.operator === '/' ? 'Phép chia cho 0' : 'Phép chia lấy dư cho 0',
              node.opStart,
              node.opEnd,
              'runtime',
            );
          }
          return node.operator === '/' ? a / b : a % b;
        case '^':
          return checkFinite(a ** b, node);
        case '=':
          return bool(nearlyEqual(a, b));
        case '<>':
          return bool(!nearlyEqual(a, b));
        case '<':
          return bool(a < b);
        case '<=':
          return bool(a <= b);
        case '>':
          return bool(a > b);
        case '>=':
          return bool(a >= b);
      }
      // Khong the toi day (TypeScript da kiem tra het cac toan tu)
      throw new FormulaError(`Toán tử "${node.operator as string}" không hỗ trợ`, node.opStart, node.opEnd, 'runtime');
    }

    case 'call': {
      const fn = FUNCTIONS[node.name];
      if (!fn) throw new FormulaError(`Hàm "${node.name}" không tồn tại`, node.start, node.nameEnd, 'reference');
      const args = node.args.map((arg) => ({ node: arg, value: () => evaluate(arg, resolve) }));
      return checkFinite(fn.evaluate(args, node), node);
    }
  }
}
