import type { DatasetColumnFormat } from '@/types/report';

/** Dinh dang gia tri o bang bao cao (dung duoc ca server va client) */
const money = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 });
const dec = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 });

export function formatCell(value: unknown, format: DatasetColumnFormat): string {
  if (value === null || value === undefined || value === '') return '';
  if (typeof value === 'boolean') return value ? 'Có' : 'Không';
  switch (format) {
    case 'money':
      return `${money.format(Number(value))} ₫`;
    case 'number':
      return money.format(Number(value));
    case 'decimal':
      return dec.format(Number(value));
    case 'percent':
      return `${dec.format(Number(value))}%`;
    case 'date': {
      const s = String(value).slice(0, 10).split('-');
      return s.length === 3 ? `${s[2]}/${s[1]}/${s[0]}` : String(value);
    }
    case 'datetime': {
      const v = String(value);
      const d = v.slice(0, 10).split('-');
      return d.length === 3 ? `${d[2]}/${d[1]}/${d[0]} ${v.slice(11, 16)}`.trim() : v;
    }
    default:
      return String(value);
  }
}

export function isNumericFormat(format: DatasetColumnFormat): boolean {
  return format === 'money' || format === 'number' || format === 'decimal' || format === 'percent';
}
