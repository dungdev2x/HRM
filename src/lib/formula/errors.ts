/**
 * Loi cua engine cong thuc.
 * Moi loi mang vi tri trong chuoi cong thuc (start/end, tinh tu 0, end khong bao gom)
 * de giao dien to dam dung doan bi loi va hien "cot" cho nguoi dung (cot = start + 1).
 */

/** Phan loai loi: cu phap (khi phan tich) hoac thuc thi (khi tinh gia tri) */
export type FormulaErrorKind = 'syntax' | 'reference' | 'runtime';

export class FormulaError extends Error {
  constructor(
    message: string,
    public readonly start: number,
    public readonly end: number,
    public readonly kind: FormulaErrorKind = 'syntax',
  ) {
    super(message);
    this.name = 'FormulaError';
  }

  /** Cot (tinh tu 1) de hien thi cho nguoi dung */
  get column(): number {
    return this.start + 1;
  }
}

/** Dang du lieu thuan cua loi (gui qua API / JSON) */
export interface FormulaErrorInfo {
  message: string;
  start: number;
  end: number;
  kind: FormulaErrorKind;
}

export function toErrorInfo(err: unknown): FormulaErrorInfo {
  if (err instanceof FormulaError) return { message: err.message, start: err.start, end: err.end, kind: err.kind };
  return { message: err instanceof Error ? err.message : String(err), start: 0, end: 0, kind: 'runtime' };
}
