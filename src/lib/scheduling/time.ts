/**
 * TIEN ICH THOI GIAN CHO BO XEP CA
 * Moi ca duoc quy ve khoang [bat dau, ket thuc) tinh bang PHUT tuyet doi ke tu 00:00 ngay dau tuan:
 *   start = day * 1440 + gio_bat_dau
 *   end   = start + do_dai_ca   (ca qua dem: gio ket thuc <= gio bat dau -> cong them 24 gio)
 * Nho do thoi gian nghi giua 2 ca bat ky = start(ca sau) - end(ca truoc), dung ca khi ca truoc qua dem.
 */

export const MINUTES_PER_DAY = 1440;

/** 'HH:MM[:SS]' -> so phut trong ngay */
export function parseTimeOfDay(value: string): number {
  const [h, m] = value.split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) throw new Error(`Giờ không hợp lệ: ${value}`);
  return h * 60 + m;
}

/** Do dai ca (phut); ca qua dem khi gio ket thuc <= gio bat dau */
export function shiftDurationMinutes(start: string, end: string): number {
  const s = parseTimeOfDay(start);
  const e = parseTimeOfDay(end);
  return e > s ? e - s : e + MINUTES_PER_DAY - s;
}

export function isOvernight(start: string, end: string): boolean {
  return parseTimeOfDay(end) <= parseTimeOfDay(start);
}

export interface Interval {
  start: number;
  end: number;
}

/** Khoang thoi gian tuyet doi cua ca bat dau vao ngay `day` (day co the am: -1 = ngay cuoi tuan truoc) */
export function shiftInterval(shift: { start: string; end: string }, day: number): Interval {
  const start = day * MINUTES_PER_DAY + parseTimeOfDay(shift.start);
  return { start, end: start + shiftDurationMinutes(shift.start, shift.end) };
}

/**
 * So gio nghi giua ca truoc (ngay prevDay) va ca sau (ngay nextDay).
 * Gia tri am = 2 ca chong lan nhau.
 */
export function restHoursBetween(
  prev: { start: string; end: string },
  prevDay: number,
  next: { start: string; end: string },
  nextDay: number,
): number {
  return (shiftInterval(next, nextDay).start - shiftInterval(prev, prevDay).end) / 60;
}

/**
 * Ca dem: it nhat 1 nua thoi gian ca nam trong khung 22:00–06:00
 * (Dieu 106 BLLD 2019: gio lam viec ban dem tinh tu 22 gio den 6 gio sang hom sau).
 */
export function isNightShift(start: string, end: string): boolean {
  const s = parseTimeOfDay(start);
  const len = shiftDurationMinutes(start, end);
  let night = 0;
  // Duyet tung phut theo buoc 15 phut la du chinh xac cho gio ca thuc te
  for (let t = 0; t < len; t += 15) {
    const minute = (s + t) % MINUTES_PER_DAY;
    if (minute >= 22 * 60 || minute < 6 * 60) night += Math.min(15, len - t);
  }
  return night * 2 >= len;
}

const WEEKDAY_NAMES = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];

/** 'YYYY-MM-DD' -> 0 (CN) .. 6 (T7) */
export function weekdayOf(date: string): number {
  const [y, m, d] = date.slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** Nhan ngay dang "Thứ 7 (12/12)" */
export function dayLabel(date: string): string {
  return `${WEEKDAY_NAMES[weekdayOf(date)]} (${date.slice(8, 10)}/${date.slice(5, 7)})`;
}
