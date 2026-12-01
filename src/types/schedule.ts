import type { DateString, TimeString } from './common';

/** Ca lam viec hien tren lich ca (kem mau) */
export interface ScheduleShift {
  id: number;
  code: string;
  name: string;
  color: string;
  start_time: TimeString;
  end_time: TimeString;
  work_hours: number;
}

/** Nguon cua ca trong 1 o lich */
/** 'off' = ca dieu chinh 'nghi ngay nay' (xoa ca cua ngay, ke ca khi co phan ca co dinh) */
export type ScheduleCellSource = 'override' | 'off' | 'recurring' | 'default' | 'none';

export interface ScheduleCell {
  shift_id: number | null;
  source: ScheduleCellSource;
}

export interface ScheduleEmployee {
  id: number;
  employee_code: string;
  full_name: string;
  department_name: string | null;
}

/** Du lieu lich ca 1 tuan */
export interface WeekSchedule {
  /** Thu 2 cua tuan */
  week_start: DateString;
  /** 7 ngay Thu 2 -> Chu nhat */
  days: DateString[];
  employees: ScheduleEmployee[];
  shifts: ScheduleShift[];
  /** Khoa `${employee_id}|${date}` */
  cells: Record<string, ScheduleCell>;
  /** Nghi phep da duyet (khoa `${employee_id}|${date}`) -> ten loai nghi */
  leaves: Record<string, string>;
  /** Ngay le trong tuan -> ten */
  holidays: Record<string, string>;
  /** Ngay thuoc thang da khoa cong */
  locked_days: DateString[];
}

/** 1 o can gan ca */
export interface ScheduleCellRef {
  employee_id: number;
  date: DateString;
}
