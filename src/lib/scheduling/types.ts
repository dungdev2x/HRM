/**
 * KIEU DU LIEU CUA BO XEP CA TU DONG
 * Thuan TypeScript, khong phu thuoc server / DB -> dung duoc o ca server, client va unit test.
 *
 * Quy uoc chi so: `day` la chi so trong mang `days` (0 = ngay dau tuan, thuong la Thu 2).
 */

/** Ca lam viec dua vao bo giai */
export interface SolverShift {
  id: number;
  name: string;
  /** Gio bat dau 'HH:MM' hoac 'HH:MM:SS' */
  start: string;
  /** Gio ket thuc; neu <= gio bat dau thi ca qua dem (ket thuc ngay hom sau) */
  end: string;
  /** So gio cong tinh vao gio lam/tuan */
  hours: number;
  /** Ca dem (neu bo trong: tu suy ra theo khung 22:00–06:00) */
  night?: boolean;
}

/** Ngu canh tuan truoc cua nhan vien (de tinh nghi giua ca va so ngay lam lien tiep qua ranh gioi tuan) */
export interface PreviousWeekContext {
  /** Ca lam ngay cuoi tuan truoc (ngay -1), null = nghi */
  lastShiftId?: number | null;
  /** So ngay lam lien tiep tinh den het ngay -1 */
  consecutiveDays?: number;
}

export interface SolverEmployee {
  id: number;
  name: string;
  /** Ngay KHONG the xep (rang buoc cung), vd truoc ngay vao lam */
  unavailableDays?: number[];
  /** Ca ua thich (rang buoc mem) */
  preferredShiftIds?: number[];
  /** Ngay muon duoc nghi (rang buoc mem) */
  preferredDaysOff?: number[];
  previous?: PreviousWeekContext;
}

/** Nhu cau: so nguoi can cho 1 ca trong 1 ngay */
export interface DemandEntry {
  shiftId: number;
  day: number;
  count: number;
}

export interface CellRef {
  employeeId: number;
  day: number;
}

/** O co dinh: bo giai khong duoc thay doi (thang da khoa cong / giu ca dieu chinh hien co) */
export interface FixedCell extends CellRef {
  shiftId: number | null;
  reason?: 'locked' | 'kept';
}

export interface CurrentCell extends CellRef {
  shiftId: number | null;
}

/** Trong so cua ham muc tieu (cang lon cang uu tien) */
export interface SolverWeights {
  /** Moi luot nguoi thieu so voi nhu cau */
  unmet: number;
  /** Lech gio lam so voi muc tieu (tinh theo binh phuong, don vi 8 gio) */
  balance: number;
  /** Lech so ca dem so voi trung binh (binh phuong) */
  night: number;
  /** Lech so ca cuoi tuan / ngay le so voi trung binh (binh phuong) */
  weekend: number;
  /** Moi lan xep trai nguyen vong (ca khong ua thich / ngay muon nghi) */
  preference: number;
  /** Moi o khac voi lich hien tai */
  change: number;
}

export interface SolverOptions {
  /** Gio lam toi da / tuan (Dieu 105 BLLD 2019: khong qua 48 gio) */
  maxWeeklyHours: number;
  /** Nghi toi thieu giua 2 ca (Dieu 109: it nhat 12 gio truoc khi chuyen ca) */
  minRestHours: number;
  /** So ngay lam lien tiep toi da (Dieu 111: moi tuan nghi it nhat 24 gio lien tuc) */
  maxConsecutiveDays: number;
  /** So ngay nghi toi thieu trong tuan */
  minDaysOffPerWeek: number;
  /** Bat muc tieu cong bang ca dem / cuoi tuan */
  fairness: boolean;
  /** Bat muc tieu it thay doi so voi lich hien tai */
  minimizeChanges: boolean;
  /** Hat giong ngau nhien: cung du lieu + cung seed -> cung ket qua */
  seed: number;
  /** So vong lap toi da cua pha tim kiem cuc bo */
  maxIterations: number;
  /** Gioi han thoi gian (ms) - chot an toan, co the lam ket qua phu thuoc toc do may */
  timeLimitMs: number;
  /** So lan thu toi da cua quay lui (backtracking) trong pha xay dung */
  backtrackBudget: number;
  weights: SolverWeights;
}

export interface SolverInput {
  /** Cac ngay trong tuan dang 'YYYY-MM-DD' */
  days: string[];
  employees: SolverEmployee[];
  shifts: SolverShift[];
  demand: DemandEntry[];
  fixed?: FixedCell[];
  /** Ngay nghi phep da duyet (rang buoc cung) */
  leaves?: CellRef[];
  /** Chi so ngay le trong tuan */
  holidays?: number[];
  /** Lich hien tai (de giam thay doi) */
  current?: CurrentCell[];
  options?: Partial<Omit<SolverOptions, 'weights'>> & { weights?: Partial<SolverWeights> };
}

/** Ly do 1 nhan vien khong the nhan 1 ca */
export type BlockReason = 'fixed' | 'leave' | 'unavailable' | 'busy' | 'hours' | 'rest' | 'consecutive' | 'daysOff';

export type ViolationKind = 'leave' | 'unavailable' | 'hours' | 'rest' | 'consecutive' | 'daysOff';

export interface HardViolation {
  kind: ViolationKind;
  employeeId: number;
  days: number[];
  message: string;
  /** true = do phuong an moi gay ra; false = co san trong cac o co dinh */
  attributable: boolean;
}

export interface AssignmentCell {
  employeeId: number;
  day: number;
  shiftId: number | null;
  fixed: boolean;
  /** Khac voi lich hien tai */
  changed: boolean;
}

export interface UnmetDemand {
  day: number;
  shiftId: number;
  required: number;
  assigned: number;
  missing: number;
  /** Thong ke ly do cua cac nhan vien khong nhan duoc ca */
  reasons: { reason: BlockReason; count: number }[];
  message: string;
}

export interface EmployeeStat {
  employeeId: number;
  hours: number;
  shifts: number;
  nights: number;
  weekends: number;
  daysOff: number;
  changes: number;
}

export interface ScoreBreakdown {
  /** Tong diem phat (cang thap cang tot) */
  total: number;
  unmet: number;
  balance: number;
  night: number;
  weekend: number;
  preference: number;
  change: number;
}

export interface SolverScore {
  breakdown: ScoreBreakdown;
  required: number;
  filled: number;
  /** % nhu cau duoc dap ung */
  coveragePct: number;
  /** Chi so cong bang gio lam (%) */
  fairnessPct: number;
  hoursMin: number;
  hoursMax: number;
  nightMin: number;
  nightMax: number;
  weekendMin: number;
  weekendMax: number;
  /** Khong co vi pham rang buoc cung nao */
  hardOk: boolean;
  changes: number;
}

export interface SolverStats {
  iterations: number;
  acceptedMoves: number;
  improvements: number;
  backtracks: number;
  elapsedMs: number;
  stoppedBy: 'converged' | 'iterations' | 'time';
  initialCost: number;
  finalCost: number;
}

export interface SolverResult {
  assignments: AssignmentCell[];
  unmet: UnmetDemand[];
  employees: EmployeeStat[];
  score: SolverScore;
  violations: HardViolation[];
  explanations: string[];
  stats: SolverStats;
  options: Omit<SolverOptions, 'weights'> & { weights: SolverWeights };
}
