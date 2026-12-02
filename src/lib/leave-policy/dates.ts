/**
 * Ham ngay thang thuan (chuoi 'YYYY-MM-DD', tinh theo UTC de khong lech mui gio).
 */

const DAY_MS = 86_400_000;

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function toUtc(date: string): Date {
  const [y, m, d] = date.slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function fromUtc(d: Date): string {
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}

export function addDays(date: string, days: number): string {
  return fromUtc(new Date(toUtc(date).getTime() + days * DAY_MS));
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function monthStart(year: number, month: number): string {
  return `${year}-${pad2(month)}-01`;
}

export function monthEnd(year: number, month: number): string {
  return `${year}-${pad2(month)}-${pad2(daysInMonth(year, month))}`;
}

export function maxDate(a: string, b: string): string {
  return a > b ? a : b;
}

export function minDate(a: string, b: string): string {
  return a < b ? a : b;
}

/** 'YYYY-MM-DD' -> 'DD/MM/YYYY' */
export function viDate(date: string | null | undefined): string {
  if (!date) return '—';
  const [y, m, d] = date.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}

/** So ngay lam viec (theo thu trong tuan) trong [from, to], bao gom 2 dau */
export function countWorkdays(from: string, to: string, weekdays: number[]): number {
  if (to < from) return 0;
  const set = new Set(weekdays);
  let count = 0;
  const end = toUtc(to).getTime();
  for (let t = toUtc(from).getTime(); t <= end; t += DAY_MS) {
    const iso = new Date(t).getUTCDay() || 7;
    if (set.has(iso)) count++;
  }
  return count;
}

/**
 * So thang tron tu ngay `from` den het ngay `through` (bao gom ca ngay through).
 * Vd 01/07/2021 -> 30/06/2026 = 60 thang (du 5 nam).
 */
export function fullMonthsThrough(from: string, through: string): number {
  if (through < from) return 0;
  const a = toUtc(from);
  const b = toUtc(addDays(through, 1));
  let months = (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + (b.getUTCMonth() - a.getUTCMonth());
  if (b.getUTCDate() < a.getUTCDate()) months -= 1;
  return Math.max(0, months);
}
