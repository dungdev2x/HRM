/**
 * MO HINH NOI BO + KIEM TRA RANG BUOC CUNG
 *
 * Lich duoc bieu dien bang mang phang `grid` kich thuoc E x D:
 *   grid[e * D + d] = chi so ca (0..S-1) hoac OFF (-1).
 * => "moi nguoi toi da 1 ca / ngay" duoc dam bao ngay boi cau truc du lieu.
 */
import { isNightShift, MINUTES_PER_DAY, parseTimeOfDay, shiftDurationMinutes, shiftInterval, weekdayOf } from './time';
import type {
  BlockReason,
  HardViolation,
  SolverInput,
  SolverOptions,
  SolverShift,
  SolverWeights,
} from './types';

export const OFF = -1;

export const DEFAULT_WEIGHTS: SolverWeights = {
  unmet: 1000,
  balance: 10,
  night: 6,
  weekend: 4,
  preference: 2,
  change: 3,
};

/** Mac dinh theo Bo luat Lao dong 2019 */
export const DEFAULT_OPTIONS: Omit<SolverOptions, 'weights'> = {
  maxWeeklyHours: 48,
  minRestHours: 12,
  maxConsecutiveDays: 6,
  minDaysOffPerWeek: 1,
  fairness: true,
  minimizeChanges: true,
  seed: 1,
  maxIterations: 20000,
  timeLimitMs: 3000,
  backtrackBudget: 2000,
};

export type ResolvedOptions = Omit<SolverOptions, 'weights'> & { weights: SolverWeights };

interface ShiftInfo extends SolverShift {
  /** Phut bat dau trong ngay */
  startMin: number;
  /** Do dai ca (phut) */
  lengthMin: number;
  isNight: boolean;
}

/** Du lieu da chuan hoa sang chi so de tinh nhanh */
export interface Model {
  E: number;
  D: number;
  S: number;
  days: string[];
  employees: SolverInput['employees'];
  shifts: ShiftInfo[];
  shiftIndex: Map<number, number>;
  opts: ResolvedOptions;
  /** demand[d * S + s] */
  demand: Int32Array;
  /** O co dinh: fixedMask[e*D+d] = 1, gia tri dat san trong grid ban dau */
  fixedMask: Uint8Array;
  fixedGrid: Int16Array;
  /** 1 = nghi phep, 2 = khong the lam (unavailable) */
  blocked: Uint8Array;
  /** Lich hien tai (OFF neu khong co ca) */
  current: Int16Array;
  /** Ngay cuoi tuan / ngay le */
  weekend: Uint8Array;
  /** Ca uu tien: prefShift[e*S+s] = 1; prefAny[e] = co khai bao ca uu tien */
  prefShift: Uint8Array;
  prefAny: Uint8Array;
  prefOff: Uint8Array;
  /** Ca ngay -1 (tuan truoc) cua tung nhan vien, -1 neu nghi */
  prevShift: Int16Array;
  prevConsecutive: Int32Array;
  /** Muc tieu gio lam / ca dem / ca cuoi tuan cua tung nhan vien (de can bang) */
  targetHours: Float64Array;
  nightTarget: Float64Array;
  weekendTarget: Float64Array;
  /** So ngay co the lam cua tung nhan vien */
  availDays: Int32Array;
}

export function resolveOptions(input: SolverInput['options']): ResolvedOptions {
  const { weights, ...rest } = input ?? {};
  const defined = Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined));
  return { ...DEFAULT_OPTIONS, ...defined, weights: { ...DEFAULT_WEIGHTS, ...(weights ?? {}) } };
}

export function buildModel(input: SolverInput): Model {
  const opts = resolveOptions(input.options);
  const E = input.employees.length;
  const D = input.days.length;
  const S = input.shifts.length;
  const shifts: ShiftInfo[] = input.shifts.map((s) => {
    return {
      ...s,
      startMin: parseTimeOfDay(s.start),
      lengthMin: shiftDurationMinutes(s.start, s.end),
      isNight: s.night ?? isNightShift(s.start, s.end),
    };
  });
  const shiftIndex = new Map(shifts.map((s, i) => [s.id, i]));
  const empIndex = new Map(input.employees.map((e, i) => [e.id, i]));

  const demand = new Int32Array(D * S);
  for (const d of input.demand) {
    const s = shiftIndex.get(d.shiftId);
    if (s === undefined || d.day < 0 || d.day >= D) continue;
    demand[d.day * S + s] = Math.max(0, Math.floor(d.count));
  }

  const fixedMask = new Uint8Array(E * D);
  const fixedGrid = new Int16Array(E * D).fill(OFF);
  for (const f of input.fixed ?? []) {
    const e = empIndex.get(f.employeeId);
    if (e === undefined || f.day < 0 || f.day >= D) continue;
    const s = f.shiftId === null ? OFF : (shiftIndex.get(f.shiftId) ?? OFF);
    fixedMask[e * D + f.day] = 1;
    fixedGrid[e * D + f.day] = s;
  }

  const blocked = new Uint8Array(E * D);
  for (const l of input.leaves ?? []) {
    const e = empIndex.get(l.employeeId);
    if (e !== undefined && l.day >= 0 && l.day < D) blocked[e * D + l.day] = 1;
  }

  const current = new Int16Array(E * D).fill(OFF);
  for (const c of input.current ?? []) {
    const e = empIndex.get(c.employeeId);
    if (e === undefined || c.day < 0 || c.day >= D || c.shiftId === null) continue;
    current[e * D + c.day] = shiftIndex.get(c.shiftId) ?? OFF;
  }

  const weekend = new Uint8Array(D);
  input.days.forEach((date, d) => {
    const wd = weekdayOf(date);
    if (wd === 0 || wd === 6) weekend[d] = 1;
  });
  for (const h of input.holidays ?? []) if (h >= 0 && h < D) weekend[h] = 1;

  const prefShift = new Uint8Array(E * S);
  const prefAny = new Uint8Array(E);
  const prefOff = new Uint8Array(E * D);
  const prevShift = new Int16Array(E).fill(OFF);
  const prevConsecutive = new Int32Array(E);
  input.employees.forEach((emp, e) => {
    for (const d of emp.unavailableDays ?? []) if (d >= 0 && d < D && !blocked[e * D + d]) blocked[e * D + d] = 2;
    for (const id of emp.preferredShiftIds ?? []) {
      const s = shiftIndex.get(id);
      if (s !== undefined) {
        prefShift[e * S + s] = 1;
        prefAny[e] = 1;
      }
    }
    for (const d of emp.preferredDaysOff ?? []) if (d >= 0 && d < D) prefOff[e * D + d] = 1;
    if (emp.previous?.lastShiftId != null) prevShift[e] = shiftIndex.get(emp.previous.lastShiftId) ?? OFF;
    prevConsecutive[e] = Math.max(0, emp.previous?.consecutiveDays ?? (prevShift[e] !== OFF ? 1 : 0));
  });

  // Muc tieu can bang: chia tong gio (nhu cau + o co dinh) theo ty le so ngay co the lam cua moi nguoi
  const availDays = new Int32Array(E);
  for (let e = 0; e < E; e++) {
    for (let d = 0; d < D; d++) {
      const i = e * D + d;
      if (fixedMask[i] ? fixedGrid[i] !== OFF : !blocked[i]) availDays[e]++;
    }
  }
  let totalHours = 0;
  let totalNights = 0;
  let totalWeekend = 0;
  for (let d = 0; d < D; d++) {
    for (let s = 0; s < S; s++) {
      let fixedCount = 0;
      for (let e = 0; e < E; e++) if (fixedMask[e * D + d] && fixedGrid[e * D + d] === s) fixedCount++;
      const n = Math.max(demand[d * S + s], fixedCount);
      totalHours += n * shifts[s].hours;
      if (shifts[s].isNight) totalNights += n;
      if (weekend[d]) totalWeekend += n;
    }
  }
  const sumAvail = availDays.reduce((a, b) => a + b, 0) || 1;
  const targetHours = new Float64Array(E);
  const nightTarget = new Float64Array(E);
  const weekendTarget = new Float64Array(E);
  for (let e = 0; e < E; e++) {
    const ratio = availDays[e] / sumAvail;
    targetHours[e] = Math.min(opts.maxWeeklyHours, totalHours * ratio);
    nightTarget[e] = totalNights * ratio;
    weekendTarget[e] = totalWeekend * ratio;
  }

  return {
    E,
    D,
    S,
    days: input.days,
    employees: input.employees,
    shifts,
    shiftIndex,
    opts,
    demand,
    fixedMask,
    fixedGrid,
    blocked,
    current,
    weekend,
    prefShift,
    prefAny,
    prefOff,
    prevShift,
    prevConsecutive,
    targetHours,
    nightTarget,
    weekendTarget,
    availDays,
  };
}

/** Phut bat dau tuyet doi cua ca s vao ngay d (xem time.ts: shiftInterval) */
function absStart(m: Model, s: number, d: number): number {
  return d * MINUTES_PER_DAY + m.shifts[s].startMin;
}

/* ------------------------------------------------------------------ */
/* Trang thai lich + kiem tra kha thi khi gan them 1 ca                */
/* ------------------------------------------------------------------ */

/** Lich dang xay dung kem bo dem gio lam de kiem tra nhanh */
export class Schedule {
  readonly grid: Int16Array;
  /** Tong gio cua tung nhan vien */
  readonly hours: Float64Array;
  /** So ngay lam cua tung nhan vien */
  readonly worked: Int32Array;

  constructor(
    readonly m: Model,
    grid?: Int16Array,
  ) {
    this.grid = grid ? Int16Array.from(grid) : Int16Array.from(m.fixedGrid);
    this.hours = new Float64Array(m.E);
    this.worked = new Int32Array(m.E);
    for (let e = 0; e < m.E; e++) {
      for (let d = 0; d < m.D; d++) {
        const s = this.grid[e * m.D + d];
        if (s !== OFF) {
          this.hours[e] += m.shifts[s].hours;
          this.worked[e]++;
        }
      }
    }
  }

  clone(): Schedule {
    return new Schedule(this.m, this.grid);
  }

  get(e: number, d: number): number {
    return this.grid[e * this.m.D + d];
  }

  set(e: number, d: number, s: number): void {
    const i = e * this.m.D + d;
    const old = this.grid[i];
    if (old !== OFF) {
      this.hours[e] -= this.m.shifts[old].hours;
      this.worked[e]--;
    }
    this.grid[i] = s;
    if (s !== OFF) {
      this.hours[e] += this.m.shifts[s].hours;
      this.worked[e]++;
    }
  }

  /**
   * Kiem tra co the gan ca `s` cho nhan vien `e` vao ngay `d` (o dang trong) khong.
   * Tra ve null neu hop le, nguoc lai tra ve ly do dau tien vi pham (thu tu uu tien co dinh de giai thich).
   */
  blockReason(e: number, d: number, s: number): BlockReason | null {
    const { m } = this;
    const i = e * m.D + d;
    if (m.fixedMask[i]) return 'fixed';
    if (m.blocked[i] === 1) return 'leave';
    if (m.blocked[i] === 2) return 'unavailable';
    if (this.grid[i] !== OFF) return 'busy';
    const shift = m.shifts[s];
    if (this.hours[e] + shift.hours > m.opts.maxWeeklyHours + 1e-9) return 'hours';
    if (!this.restOk(e, d, s)) return 'rest';
    if (this.runLengthWith(e, d) > m.opts.maxConsecutiveDays) return 'consecutive';
    if (this.worked[e] + 1 > m.D - m.opts.minDaysOffPerWeek) return 'daysOff';
    return null;
  }

  canAssign(e: number, d: number, s: number): boolean {
    return this.blockReason(e, d, s) === null;
  }

  /** Nghi giua ca moi va ca gan nhat phia truoc / phia sau (ke ca ca ngay cuoi tuan truoc) */
  private restOk(e: number, d: number, s: number): boolean {
    const { m } = this;
    const minRest = m.opts.minRestHours * 60;
    const meStart = absStart(m, s, d);
    const meEnd = meStart + m.shifts[s].lengthMin;
    for (let p = d - 1; p >= -1; p--) {
      const ps = p >= 0 ? this.get(e, p) : m.prevShift[e];
      if (ps === OFF) continue;
      if (meStart - (absStart(m, ps, p) + m.shifts[ps].lengthMin) < minRest) return false;
      break;
    }
    for (let n = d + 1; n < m.D; n++) {
      const ns = this.get(e, n);
      if (ns === OFF) continue;
      if (absStart(m, ns, n) - meEnd < minRest) return false;
      break;
    }
    return true;
  }

  /** Do dai chuoi ngay lam lien tiep chua ngay d neu gan them ca vao ngay d */
  private runLengthWith(e: number, d: number): number {
    const { m } = this;
    let left = 0;
    let p = d - 1;
    while (p >= 0 && this.get(e, p) !== OFF) {
      left++;
      p--;
    }
    if (p < 0) left += m.prevConsecutive[e];
    let right = 0;
    for (let n = d + 1; n < m.D && this.get(e, n) !== OFF; n++) right++;
    return left + 1 + right;
  }
}

/* ------------------------------------------------------------------ */
/* Tim vi pham rang buoc cung tren 1 lich hoan chinh                    */
/* ------------------------------------------------------------------ */

const fmt = (n: number): string => (Number.isInteger(n) ? String(n) : n.toFixed(1));

/**
 * Liet ke moi vi pham rang buoc cung. `attributable` = vi pham co lien quan it nhat 1 o
 * KHONG co dinh (tuc do phuong an gay ra) - phuong an hop le khi khong co vi pham loai nay.
 */
export function findHardViolations(m: Model, grid: Int16Array): HardViolation[] {
  const out: HardViolation[] = [];
  const { D, opts } = m;
  for (let e = 0; e < m.E; e++) {
    const emp = m.employees[e];
    const at = (d: number): number => grid[e * D + d];
    const isFree = (d: number): boolean => !m.fixedMask[e * D + d] && at(d) !== OFF;
    const workDays: number[] = [];
    let hours = 0;
    for (let d = 0; d < D; d++) {
      const s = at(d);
      if (s === OFF) continue;
      workDays.push(d);
      hours += m.shifts[s].hours;
      const b = m.blocked[e * D + d];
      if (b) {
        out.push({
          kind: b === 1 ? 'leave' : 'unavailable',
          employeeId: emp.id,
          days: [d],
          message: `${emp.name} được xếp ca vào ngày ${b === 1 ? 'nghỉ phép' : 'không thể làm việc'}`,
          attributable: isFree(d),
        });
      }
    }
    if (hours > opts.maxWeeklyHours + 1e-9) {
      out.push({
        kind: 'hours',
        employeeId: emp.id,
        days: workDays,
        message: `${emp.name} làm ${fmt(hours)} giờ/tuần, vượt mức ${opts.maxWeeklyHours} giờ`,
        attributable: workDays.some(isFree),
      });
    }
    if (workDays.length > D - opts.minDaysOffPerWeek) {
      out.push({
        kind: 'daysOff',
        employeeId: emp.id,
        days: workDays,
        message: `${emp.name} không có đủ ${opts.minDaysOffPerWeek} ngày nghỉ trong tuần`,
        attributable: workDays.some(isFree),
      });
    }
    // Nghi giua 2 ca lien tiep (ke ca ca cuoi tuan truoc)
    let prevDay = m.prevShift[e] !== OFF ? -1 : null;
    for (const d of workDays) {
      if (prevDay !== null) {
        const ps = prevDay === -1 ? m.prevShift[e] : at(prevDay);
        const rest = (shiftInterval(m.shifts[at(d)], d).start - shiftInterval(m.shifts[ps], prevDay).end) / 60;
        if (rest < opts.minRestHours - 1e-9) {
          out.push({
            kind: 'rest',
            employeeId: emp.id,
            days: prevDay >= 0 ? [prevDay, d] : [d],
            message: `${emp.name} chỉ được nghỉ ${fmt(Math.max(0, rest))} giờ giữa hai ca (tối thiểu ${opts.minRestHours} giờ)`,
            attributable: (prevDay >= 0 && isFree(prevDay)) || isFree(d),
          });
        }
      }
      prevDay = d;
    }
    // Chuoi ngay lam lien tiep
    let run = m.prevConsecutive[e];
    let runDays: number[] = [];
    let reported = false;
    for (let d = 0; d <= D; d++) {
      if (d < D && at(d) !== OFF) {
        run++;
        runDays.push(d);
        continue;
      }
      if (run > opts.maxConsecutiveDays && !reported) {
        out.push({
          kind: 'consecutive',
          employeeId: emp.id,
          days: runDays,
          message: `${emp.name} làm ${run} ngày liên tiếp (tối đa ${opts.maxConsecutiveDays} ngày)`,
          attributable: runDays.some(isFree),
        });
        reported = true;
      }
      run = 0;
      runDays = [];
    }
  }
  return out;
}
