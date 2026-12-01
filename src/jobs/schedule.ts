/**
 * Tinh thoi diem den han cua tac vu dinh ky (ham thuan - test duoc).
 * Gio tinh theo Viet Nam (UTC+7, khong co gio mua he).
 */
import type { JobSchedule } from '../types/security';

const VN_OFFSET_MS = 7 * 3600_000;

interface VnParts {
  y: number;
  m: number;
  d: number;
  h: number;
}

function vnParts(date: Date): VnParts {
  const v = new Date(date.getTime() + VN_OFFSET_MS);
  return { y: v.getUTCFullYear(), m: v.getUTCMonth(), d: v.getUTCDate(), h: v.getUTCHours() };
}

/** Thoi diem (UTC) ung voi gio Viet Nam y-m-d h:00 */
export function vnTime(y: number, m: number, d: number, h: number): Date {
  return new Date(Date.UTC(y, m, d, h) - VN_OFFSET_MS);
}

/** Moc chay gan nhat (<= now) cua lich; tac vu den han neu lan chay cuoi truoc moc nay */
export function latestAnchor(schedule: JobSchedule, now: Date): Date {
  const p = vnParts(now);
  const pick = (current: Date, previous: Date): Date => (now >= current ? current : previous);
  switch (schedule) {
    case 'every_5_minutes':
      // Cho phep lech 30 giay de khong bo lo nhip khi tick moi phut
      return new Date(now.getTime() - 5 * 60_000 + 30_000);
    case 'hourly':
      return vnTime(p.y, p.m, p.d, p.h);
    case 'daily_0100':
      return pick(vnTime(p.y, p.m, p.d, 1), vnTime(p.y, p.m, p.d - 1, 1));
    case 'daily_0700':
      return pick(vnTime(p.y, p.m, p.d, 7), vnTime(p.y, p.m, p.d - 1, 7));
    case 'monthly_first_day':
      return pick(vnTime(p.y, p.m, 1, 1), vnTime(p.y, p.m - 1, 1, 1));
    case 'yearly_jan_1':
      return pick(vnTime(p.y, 0, 1, 1), vnTime(p.y - 1, 0, 1, 1));
  }
}

/** Lich chay thua (thang/nam): lan dau chi ghi moc, khong chay ngay de tranh xu ly bat ngo */
export function needsBaseline(schedule: JobSchedule): boolean {
  return schedule === 'monthly_first_day' || schedule === 'yearly_jan_1';
}

/**
 * @param lastRunAt lan chay (hoac moc khoi tao) gan nhat; null = chua tung chay
 */
export function isDue(schedule: JobSchedule, lastRunAt: Date | null, now: Date = new Date()): boolean {
  if (!lastRunAt) return !needsBaseline(schedule);
  return lastRunAt < latestAnchor(schedule, now);
}

/** Chuyen 'YYYY-MM-DD HH:mm:ss' (gio VN, luu trong DB) thanh Date */
export function parseVnDateTime(value: string): Date {
  return new Date(`${value.replace(' ', 'T')}+07:00`);
}
