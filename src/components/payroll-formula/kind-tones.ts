import type { BadgeTone } from '@/components/ui/Badge';
import type { FormulaComponentKind } from '@/types/payroll-formula';

/** Mau nhan theo loai thanh phan luong */
export const KIND_TONES: Record<FormulaComponentKind, BadgeTone> = {
  earning: 'green',
  deduction: 'red',
  info: 'gray',
};
