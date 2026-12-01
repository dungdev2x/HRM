import { CheckInWidget } from '@/components/attendance/CheckInWidget';
import { getTodayAttendance } from '@/services/attendance.service';

/** Khoi cham cong hom nay tren dashboard (server lay du lieu, client xu ly nut bam) */
export async function TodayAttendancePanel({ employeeId, variant = 'card' }: { employeeId: number; variant?: 'card' | 'hero' }) {
  const today = await getTodayAttendance(employeeId);
  return <CheckInWidget today={today} variant={variant} />;
}
