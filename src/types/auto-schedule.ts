import type { EmployeeStat, HardViolation, SolverScore, SolverStats, UnmetDemand } from '@/lib/scheduling/types';
import type { DateString } from './common';

/** Tuy chon xep ca tu dong (gui tu giao dien) */
export interface AutoScheduleOptions {
  max_weekly_hours: number;
  min_rest_hours: number;
  max_consecutive_days: number;
  /** Giu nguyen cac o da dieu chinh tay (ca dieu chinh / nghi) */
  keep_current_overrides: boolean;
  /** Chia deu ca dem / cuoi tuan */
  fairness: boolean;
  /** Han che thay doi so voi lich hien tai */
  minimize_changes: boolean;
  seed: number;
}

/** Nhu cau 1 ca: so nguoi can cho 7 ngay (Thu 2 -> Chu nhat) */
export interface AutoScheduleDemandRow {
  shift_id: number;
  counts: number[];
}

/** O lich trong phuong an de xuat */
export interface AutoScheduleCell {
  shift_id: number | null;
  /** Khac voi lich hien tai */
  changed: boolean;
  /** O co dinh (thang khoa cong / giu ca dieu chinh) */
  fixed: boolean;
}

export interface AutoScheduleUnmet extends UnmetDemand {
  date: DateString;
}

/** Ket qua xem truoc (chua ghi DB) */
export interface AutoSchedulePreview {
  week_start: DateString;
  days: DateString[];
  /** Khoa `${employee_id}|${date}` */
  cells: Record<string, AutoScheduleCell>;
  score: SolverScore;
  unmet: AutoScheduleUnmet[];
  violations: HardViolation[];
  /** Thong ke theo nhan vien (khoa employee_id) */
  employees: Record<number, EmployeeStat>;
  explanations: string[];
  stats: SolverStats;
  /** So o se duoc ghi khi ap dung */
  pending_writes: number;
}

export interface AutoScheduleApplyResult {
  written: number;
  shifts: number;
  days_off: number;
}
