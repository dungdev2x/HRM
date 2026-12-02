/**
 * Bang mau & ky hieu cho bieu do (giao dien sang).
 * Mau chuoi (categorical) dung THU TU CO DINH - thu tu nay da duoc kiem tra an toan
 * cho nguoi mu mau; khong xao tron, khong sinh them mau. Qua 8 chuoi thi gop "Khác".
 */
/** Mau chuoi: lay tu bien CSS --series-N (globals.css) nen tu doi theo che do sang / toi */
export const SERIES_COLORS = [
  'var(--series-1)', // 1 xanh duong
  'var(--series-2)', // 2 cam
  'var(--series-3)', // 3 xanh ngoc
  'var(--series-4)', // 4 vang
  'var(--series-5)', // 5 hong
  'var(--series-6)', // 6 xanh la
  'var(--series-7)', // 7 tim
  'var(--series-8)', // 8 do
] as const;

/** Muc / luoi / truc / nen bieu do - bien CSS theo che do sang / toi */
export const CHART_INK = {
  primary: 'var(--chart-ink-primary)',
  secondary: 'var(--chart-ink-secondary)',
  grid: 'var(--chart-grid)',
  axis: 'var(--chart-axis)',
  surface: 'var(--chart-surface)',
} as const;

export function seriesColor(index: number): string {
  return SERIES_COLORS[index % SERIES_COLORS.length];
}

const compactFormatter = new Intl.NumberFormat('vi-VN', { notation: 'compact', maximumFractionDigits: 1 });
const plainFormatter = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 });

/** So gon cho truc: 1.200.000 -> "1,2 Tr" */
export function formatCompact(v: number): string {
  return Math.abs(v) >= 10000 ? compactFormatter.format(v) : plainFormatter.format(v);
}

/** Chia truc "dep": tra ve gia tri tran va cac moc (khoang 4 moc) */
export function niceScale(max: number, targetTicks = 4, integer = false): { max: number; ticks: number[] } {
  if (max <= 0) return { max: 1, ticks: [0, 1] };
  const rough = max / targetTicks;
  const pow = 10 ** Math.floor(Math.log10(rough));
  const found = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= rough && (!integer || Number.isInteger(s))) ?? 10 * pow;
  // Du lieu dem (so nguoi, so don): buoc chia toi thieu 1, khong hien 0,3 / 0,5 nguoi
  const step = integer ? Math.max(1, Math.round(found)) : found;
  const niceMax = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let t = 0; t <= niceMax + step / 2; t += step) ticks.push(Math.round(t * 1e6) / 1e6);
  return { max: niceMax, ticks };
}

/** Kieu dinh dang gia tri (truyen duoc tu Server Component sang Client Component) */
export type ValueFormat = 'number' | 'currency' | 'percent' | 'decimal';

const currencyFmt = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 });
const intFmt = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 });
const decFmt = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 });

export function formatValue(v: number, f: ValueFormat = 'number'): string {
  switch (f) {
    case 'currency':
      return currencyFmt.format(v);
    case 'percent':
      return `${decFmt.format(v)}%`;
    case 'decimal':
      return decFmt.format(v);
    default:
      return intFmt.format(v);
  }
}
