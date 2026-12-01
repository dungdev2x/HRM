import 'server-only';
import { execute, getPool, query, queryOne, type Queryable } from '@/lib/db';
import { AppError } from '@/lib/errors';
import type { AttendanceLockWithUser } from '@/types/report';

/**
 * Khoa cong theo thang: sau khi chot cong tinh luong, khong cho sua cham cong cua thang do.
 * Dung boi attendance.service (chan sua), trang bang cong (khoa/mo) va
 * module luong (tu dong khoa khi duyet bang luong - xem lockMonth).
 */

export async function listLocks(year?: number): Promise<AttendanceLockWithUser[]> {
  return query<AttendanceLockWithUser>(
    `SELECT l.*, u.full_name AS locked_by_name FROM attendance_locks l LEFT JOIN users u ON u.id = l.locked_by
     ${year ? 'WHERE l.year = ?' : ''} ORDER BY l.year DESC, l.month DESC`,
    year ? [year] : [],
  );
}

export async function getLock(year: number, month: number, conn: Queryable = getPool()): Promise<AttendanceLockWithUser | null> {
  return queryOne<AttendanceLockWithUser>(
    `SELECT l.*, u.full_name AS locked_by_name FROM attendance_locks l LEFT JOIN users u ON u.id = l.locked_by
     WHERE l.year = ? AND l.month = ?`,
    [year, month],
    conn,
  );
}

/** Khoa cong thang (idempotent: da khoa thi giu nguyen) */
export async function lockMonth(year: number, month: number, userId: number | null, note: string | null = null, conn: Queryable = getPool()): Promise<void> {
  await execute(
    'INSERT IGNORE INTO attendance_locks (year, month, note, locked_by) VALUES (?, ?, ?, ?)',
    [year, month, note, userId],
    conn,
  );
}

export async function unlockMonth(year: number, month: number, conn: Queryable = getPool()): Promise<void> {
  await execute('DELETE FROM attendance_locks WHERE year = ? AND month = ?', [year, month], conn);
}

/** Ngay 'YYYY-MM-DD' co thuoc thang da khoa khong */
export async function isDateLocked(date: string, conn: Queryable = getPool()): Promise<boolean> {
  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(5, 7));
  return (await getLock(year, month, conn)) !== null;
}

/** Nem loi neu ngay thuoc thang da khoa cong */
export async function assertDateUnlocked(date: string, conn: Queryable = getPool()): Promise<void> {
  if (await isDateLocked(date, conn)) {
    throw new AppError(`Tháng ${Number(date.slice(5, 7))}/${date.slice(0, 4)} đã khóa công, không thể thay đổi chấm công`, 409);
  }
}
