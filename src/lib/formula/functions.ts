/**
 * Thu vien ham dung san trong cong thuc.
 *
 * Moi tham so duoc truyen vao duoi dang "thunk" (ham chua tinh) de cac ham nhu IF / IFS chi tinh
 * nhanh duoc chon (danh gia luoi - lazy evaluation). Nho vay IF(CONG_CHUAN > 0, X / CONG_CHUAN, 0)
 * khong bao loi chia cho 0 khi CONG_CHUAN = 0.
 */
import type { CallNode, FormulaNode } from './ast';
import { FormulaError } from './errors';

/** Tham so cua ham: nut AST (de bao loi dung vi tri) + ham lay gia tri */
export interface FunctionArg {
  node: FormulaNode;
  value: () => number;
}

export interface FunctionDef {
  name: string;
  minArgs: number;
  maxArgs: number;
  /** Cu phap hien thi trong bang tra cuu */
  signature: string;
  description: string;
  example: string;
  evaluate: (args: FunctionArg[], call: CallNode) => number;
}

const MAX_DIGITS = 12;

/** Doc so chu so lam tron (so nguyen trong [-12, 12]) */
function readDigits(arg: FunctionArg | undefined, fn: string): number {
  if (!arg) return 0;
  const n = arg.value();
  if (!Number.isInteger(n) || Math.abs(n) > MAX_DIGITS) {
    throw new FormulaError(
      `Tham số số chữ số của hàm ${fn} phải là số nguyên từ -${MAX_DIGITS} đến ${MAX_DIGITS} (nhận ${n})`,
      arg.node.start,
      arg.node.end,
      'runtime',
    );
  }
  return n;
}

/**
 * Dich chuyen dau thap phan bang chuoi mu (tranh sai so dau phay dong: 1.005 * 100 = 100.49999...).
 * shift(1.005, 2) = 100.5 chinh xac.
 */
function shift(x: number, digits: number): number {
  const [mantissa, exp = '0'] = String(x).split('e');
  return Number(`${mantissa}e${Number(exp) + digits}`);
}

/** Lam tron ve "digits" chu so theo ham lam tron cho truoc; digits am = lam tron hang chuc, tram, nghin... */
function roundWith(x: number, digits: number, op: (v: number) => number): number {
  if (digits === 0) return op(x);
  return shift(op(shift(x, digits)), -digits);
}

/** Lam tron "nua xa so 0" nhu Excel: ROUND(2.5) = 3, ROUND(-2.5) = -3 */
const roundHalfAway = (v: number): number => Math.sign(v) * Math.round(Math.abs(v));

const truthy = (v: number): boolean => v !== 0;

export const FUNCTIONS: Record<string, FunctionDef> = {
  IF: {
    name: 'IF',
    minArgs: 2,
    maxArgs: 3,
    signature: 'IF(điều_kiện, giá_trị_đúng, [giá_trị_sai])',
    description: 'Trả về giá_trị_đúng nếu điều kiện khác 0, ngược lại trả về giá_trị_sai (mặc định 0). Chỉ nhánh được chọn mới được tính.',
    example: 'IF(SO_LAN_DI_MUON > 3, 200000, 0)',
    evaluate: ([cond, yes, no]) => (truthy(cond.value()) ? yes.value() : no ? no.value() : 0),
  },
  IFS: {
    name: 'IFS',
    minArgs: 2,
    maxArgs: Infinity,
    signature: 'IFS(đk_1, giá_trị_1, đk_2, giá_trị_2, ..., [mặc_định])',
    description: 'Xét lần lượt từng điều kiện, trả về giá trị của điều kiện đúng đầu tiên. Thích hợp cho bậc thang (thâm niên, KPI). Không điều kiện nào đúng thì trả về mặc_định (hoặc 0).',
    example: 'IFS(THAM_NIEN_NAM >= 5, 1000000, THAM_NIEN_NAM >= 2, 500000, 0)',
    evaluate: (args) => {
      let i = 0;
      for (; i + 1 < args.length; i += 2) {
        if (truthy(args[i].value())) return args[i + 1].value();
      }
      return i < args.length ? args[i].value() : 0;
    },
  },
  MIN: {
    name: 'MIN',
    minArgs: 1,
    maxArgs: Infinity,
    signature: 'MIN(a, b, ...)',
    description: 'Giá trị nhỏ nhất. Hay dùng để áp trần: MIN(x, 2000000).',
    example: 'MIN(PHU_CAP, 5000000)',
    evaluate: (args) => Math.min(...args.map((a) => a.value())),
  },
  MAX: {
    name: 'MAX',
    minArgs: 1,
    maxArgs: Infinity,
    signature: 'MAX(a, b, ...)',
    description: 'Giá trị lớn nhất. Hay dùng để chặn âm: MAX(0, x).',
    example: 'MAX(0, NGAY_CONG - 20) * 100000',
    evaluate: (args) => Math.max(...args.map((a) => a.value())),
  },
  SUM: {
    name: 'SUM',
    minArgs: 1,
    maxArgs: Infinity,
    signature: 'SUM(a, b, ...)',
    description: 'Tổng các giá trị.',
    example: 'SUM(PHU_CAP, THUONG)',
    evaluate: (args) => args.reduce((s, a) => s + a.value(), 0),
  },
  ROUND: {
    name: 'ROUND',
    minArgs: 1,
    maxArgs: 2,
    signature: 'ROUND(x, [số_chữ_số])',
    description: 'Làm tròn (nửa xa 0, như Excel). Số chữ số âm để làm tròn hàng nghìn: ROUND(x, -3).',
    example: 'ROUND(LUONG_CB / CONG_CHUAN, -3)',
    evaluate: ([x, d]) => roundWith(x.value(), readDigits(d, 'ROUND'), roundHalfAway),
  },
  FLOOR: {
    name: 'FLOOR',
    minArgs: 1,
    maxArgs: 2,
    signature: 'FLOOR(x, [số_chữ_số])',
    description: 'Làm tròn xuống.',
    example: 'FLOOR(THAM_NIEN_THANG / 12)',
    evaluate: ([x, d]) => roundWith(x.value(), readDigits(d, 'FLOOR'), Math.floor),
  },
  CEIL: {
    name: 'CEIL',
    minArgs: 1,
    maxArgs: 2,
    signature: 'CEIL(x, [số_chữ_số])',
    description: 'Làm tròn lên.',
    example: 'CEIL(PHUT_DI_MUON / 30)',
    evaluate: ([x, d]) => roundWith(x.value(), readDigits(d, 'CEIL'), Math.ceil),
  },
  ABS: {
    name: 'ABS',
    minArgs: 1,
    maxArgs: 1,
    signature: 'ABS(x)',
    description: 'Giá trị tuyệt đối.',
    example: 'ABS(NGAY_CONG - CONG_CHUAN)',
    evaluate: ([x]) => Math.abs(x.value()),
  },
  CLAMP: {
    name: 'CLAMP',
    minArgs: 3,
    maxArgs: 3,
    signature: 'CLAMP(x, nhỏ_nhất, lớn_nhất)',
    description: 'Giới hạn x trong khoảng [nhỏ_nhất, lớn_nhất].',
    example: 'CLAMP(SO_LAN_DI_MUON * 50000, 0, 500000)',
    evaluate: ([x, lo, hi], call) => {
      const a = lo.value();
      const b = hi.value();
      if (a > b) throw new FormulaError(`Hàm CLAMP: cận dưới (${a}) lớn hơn cận trên (${b})`, call.start, call.end, 'runtime');
      return Math.min(Math.max(x.value(), a), b);
    },
  },
};

export const FUNCTION_NAMES = Object.keys(FUNCTIONS);
