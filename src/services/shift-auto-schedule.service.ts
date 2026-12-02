import 'server-only';
import { execute, query, transaction } from '@/lib/db';
import { AppError } from '@/lib/errors';
import { solveSchedule, validateProposal, type SolverInput } from '@/lib/scheduling';
import type { SolverEmployee } from '@/lib/scheduling/types';
import { isoWeekday, parseDate } from '@/lib/workdays';
import type { SessionUser } from '@/types';
import type { AutoScheduleApplyResult, AutoSchedulePreview, AutoScheduleUnmet } from '@/types/auto-schedule';
import type { WeekSchedule } from '@/types/schedule';
import type { AutoScheduleApplyInput, AutoScheduleInput } from '@/validations/shift-schedule';
import { addDaysISO, assertCanEditEmployees, getWeekSchedule } from './shift-schedule.service';

/**
 * XEP CA TU DONG (lop ket noi giua DB va bo giai thuan src/lib/scheduling)
 * - preview: doc lich tuan (cung bo loc / pham vi voi bang lich ca), dung du lieu cho bo giai, tra phuong an. KHONG ghi DB.
 * - apply:   doc lai du lieu MOI NHAT, kiem tra lai rang buoc cung cua phuong an, ghi phan chenh lech
 *            thanh ca dieu chinh 1 ngay (shift_assignments.is_override = 1) trong 1 transaction.
 */

const key = (employeeId: number, date: string): string => `${employeeId}|${date}`;

/** Thoi gian toi da cho bo giai trong 1 request (ms) */
const SOLVER_TIME_LIMIT_MS = 4000;

interface PreparedRun {
  schedule: WeekSchedule;
  input: SolverInput;
  /** Khoa cac o co dinh */
  fixedKeys: Set<string>;
  /** Khoa cac o nghi phep / chua vao lam: de xuat "nghi" o day khong can ghi gi */
  blockedKeys: Set<string>;
}

/** So ngay lam lien tiep tinh den Chu nhat tuan truoc + ca ngay Chu nhat do */
function previousContext(prev: WeekSchedule, employeeId: number): SolverEmployee['previous'] {
  let consecutive = 0;
  let lastShiftId: number | null = null;
  for (let i = prev.days.length - 1; i >= 0; i--) {
    const k = key(employeeId, prev.days[i]);
    const sid = prev.leaves[k] ? null : (prev.cells[k]?.shift_id ?? null);
    if (i === prev.days.length - 1) lastShiftId = sid;
    if (sid === null) break;
    consecutive++;
  }
  return { lastShiftId, consecutiveDays: consecutive };
}

async function prepare(user: SessionUser, req: AutoScheduleInput): Promise<PreparedRun> {
  const filter = { week: req.week, department_id: req.department_id ?? undefined, search: req.search ?? undefined };
  const schedule = await getWeekSchedule(user, filter);
  const { days, employees } = schedule;
  const prev = await getWeekSchedule(user, { ...filter, week: addDaysISO(schedule.week_start, -7) });

  const empIds = employees.map((e) => e.id);
  const [shiftFlags, hireRows] = await Promise.all([
    query<{ id: number; is_night_shift: boolean }>('SELECT id, is_night_shift FROM work_shifts WHERE is_active = 1'),
    empIds.length
      ? query<{ id: number; hire_date: string }>(
          `SELECT id, hire_date FROM employees WHERE id IN (${empIds.map(() => '?').join(',')})`,
          empIds,
        )
      : Promise.resolve([]),
  ]);
  const nightFlag = new Map(shiftFlags.map((s) => [s.id, Boolean(s.is_night_shift)]));
  const hireDate = new Map(hireRows.map((r) => [r.id, String(r.hire_date).slice(0, 10)]));
  const locked = new Set(schedule.locked_days);
  const opts = req.options;

  const fixedKeys = new Set<string>();
  const blockedKeys = new Set<string>();
  const fixed: NonNullable<SolverInput['fixed']> = [];
  const leaves: NonNullable<SolverInput['leaves']> = [];
  const current: NonNullable<SolverInput['current']> = [];

  const solverEmployees: SolverEmployee[] = employees.map((emp) => {
    const unavailableDays: number[] = [];
    const preferred = new Set<number>();
    days.forEach((date, day) => {
      const k = key(emp.id, date);
      const cell = schedule.cells[k];
      const shiftId = cell?.shift_id ?? null;
      current.push({ employeeId: emp.id, day, shiftId });
      if (cell?.source === 'recurring' && shiftId) preferred.add(shiftId);
      if (schedule.leaves[k]) {
        leaves.push({ employeeId: emp.id, day });
        blockedKeys.add(k);
      }
      const hd = hireDate.get(emp.id);
      if (hd && date < hd) {
        unavailableDays.push(day);
        blockedKeys.add(k);
      }
      const keep = opts.keep_current_overrides && (cell?.source === 'override' || cell?.source === 'off');
      if (locked.has(date) || keep) {
        fixed.push({ employeeId: emp.id, day, shiftId, reason: locked.has(date) ? 'locked' : 'kept' });
        fixedKeys.add(k);
      }
    });
    return {
      id: emp.id,
      name: emp.full_name,
      unavailableDays,
      // Nguyen vong: ca trong phan ca co dinh cua nhan vien (ca quen thuoc)
      preferredShiftIds: [...preferred],
      previous: previousContext(prev, emp.id),
    };
  });

  const shiftIds = new Set(schedule.shifts.map((s) => s.id));
  const demand = req.demand
    .filter((row) => shiftIds.has(row.shift_id))
    .flatMap((row) => row.counts.map((count, day) => ({ shiftId: row.shift_id, day, count })));

  const input: SolverInput = {
    days,
    employees: solverEmployees,
    shifts: schedule.shifts.map((s) => ({
      id: s.id,
      name: s.name,
      start: s.start_time,
      end: s.end_time,
      hours: s.work_hours,
      // Co danh dau ca dem trong danh muc -> dung; nguoc lai tu suy ra theo khung 22h–6h
      night: nightFlag.get(s.id) ? true : undefined,
    })),
    demand,
    fixed,
    leaves,
    holidays: days.map((d, i) => (schedule.holidays[d] ? i : -1)).filter((i) => i >= 0),
    current,
    options: {
      maxWeeklyHours: opts.max_weekly_hours,
      minRestHours: opts.min_rest_hours,
      maxConsecutiveDays: opts.max_consecutive_days,
      minDaysOffPerWeek: 1,
      fairness: opts.fairness,
      minimizeChanges: opts.minimize_changes,
      seed: opts.seed,
      timeLimitMs: SOLVER_TIME_LIMIT_MS,
    },
  };
  return { schedule, input, fixedKeys, blockedKeys };
}

/** O can ghi khi ap dung: ca moi (so) hoac 'off' (nghi, de lan phan ca co dinh / ca mac dinh) */
interface PendingWrite {
  employee_id: number;
  date: string;
  value: number | 'off';
}

/**
 * Chi ghi phan chenh lech so voi lich hien tai:
 * - de xuat ca X, hien tai khac X           -> ca dieu chinh X
 * - de xuat nghi, hien tai dang co ca       -> ca dieu chinh 'nghi' (vi neu khong, phan ca co dinh / ca mac dinh van ap dung)
 * - de xuat trung lich hien tai             -> khong ghi (giu nguon phan ca co dinh)
 */
function diffWrites(run: PreparedRun, proposal: Map<string, number | null>): PendingWrite[] {
  const { schedule, fixedKeys, blockedKeys } = run;
  const out: PendingWrite[] = [];
  for (const emp of schedule.employees) {
    for (const date of schedule.days) {
      const k = key(emp.id, date);
      if (fixedKeys.has(k) || !proposal.has(k)) continue;
      const next = proposal.get(k) ?? null;
      const now = schedule.cells[k]?.shift_id ?? null;
      // Ngay nghi phep / chua vao lam da la ngay khong di lam -> khong can tao ca 'nghi'
      if (next === now || (next === null && blockedKeys.has(k))) continue;
      out.push({ employee_id: emp.id, date, value: next === null ? 'off' : next });
    }
  }
  return out;
}

export async function previewAutoSchedule(user: SessionUser, req: AutoScheduleInput): Promise<AutoSchedulePreview> {
  await assertCanEditEmployees(user, []);
  const run = await prepare(user, req);
  const { schedule, input } = run;
  if (schedule.employees.length === 0) throw new AppError('Không có nhân viên nào trong phạm vi / bộ lọc hiện tại', 422);
  if (schedule.shifts.length === 0) throw new AppError('Chưa có ca làm việc nào đang hoạt động', 422);

  const result = solveSchedule(input);
  const cells: AutoSchedulePreview['cells'] = {};
  const proposal = new Map<string, number | null>();
  for (const a of result.assignments) {
    const k = key(a.employeeId, schedule.days[a.day]);
    cells[k] = { shift_id: a.shiftId, changed: a.changed && !(a.shiftId === null && run.blockedKeys.has(k)), fixed: a.fixed };
    proposal.set(k, a.shiftId);
  }
  const unmet: AutoScheduleUnmet[] = result.unmet.map((u) => ({ ...u, date: schedule.days[u.day] }));
  return {
    week_start: schedule.week_start,
    days: schedule.days,
    cells,
    score: result.score,
    unmet,
    violations: result.violations,
    employees: Object.fromEntries(result.employees.map((e) => [e.employeeId, e])),
    explanations: result.explanations,
    stats: result.stats,
    pending_writes: diffWrites(run, proposal).length,
  };
}

/** Ghi hang loat ca dieu chinh (xoa ca dieu chinh cu cua o roi chen moi) - theo lo de giam so truy van */
async function writeBatch(writes: PendingWrite[], conn: Parameters<typeof execute>[2]): Promise<void> {
  const CHUNK = 200;
  for (let i = 0; i < writes.length; i += CHUNK) {
    const part = writes.slice(i, i + CHUNK);
    await execute(
      `DELETE FROM shift_assignments
       WHERE is_override = 1 AND effective_from = effective_to
         AND (employee_id, effective_from) IN (${part.map(() => '(?, ?)').join(', ')})`,
      part.flatMap((w) => [w.employee_id, w.date]),
      conn,
    );
    await execute(
      `INSERT INTO shift_assignments (employee_id, shift_id, effective_from, effective_to, weekdays, is_override, note)
       VALUES ${part.map(() => '(?, ?, ?, ?, ?, 1, ?)').join(', ')}`,
      part.flatMap((w) => [
        w.employee_id,
        w.value === 'off' ? null : w.value,
        w.date,
        w.date,
        String(isoWeekday(parseDate(w.date))),
        w.value === 'off' ? 'Nghỉ (xếp ca tự động)' : 'Xếp ca tự động',
      ]),
      conn,
    );
  }
}

export async function applyAutoSchedule(user: SessionUser, req: AutoScheduleApplyInput): Promise<AutoScheduleApplyResult> {
  // Du lieu moi nhat (nghi phep vua duyet, thang vua khoa cong, ca vua sua tay...)
  const run = await prepare(user, req);
  const { schedule, input } = run;
  const empSet = new Set(schedule.employees.map((e) => e.id));
  const dayIndex = new Map(schedule.days.map((d, i) => [d, i]));
  const shiftSet = new Set(schedule.shifts.map((s) => s.id));

  const proposal = new Map<string, number | null>();
  for (const a of req.assignments) {
    if (!empSet.has(a.employee_id)) throw new AppError('Phương án có nhân viên ngoài phạm vi quản lý hoặc bộ lọc hiện tại', 403);
    if (!dayIndex.has(a.date)) throw new AppError(`Ngày ${a.date} không thuộc tuần đang xếp`, 422);
    if (a.shift_id !== null && !shiftSet.has(a.shift_id)) throw new AppError('Phương án có ca làm việc đã ngừng sử dụng', 422);
    proposal.set(key(a.employee_id, a.date), a.shift_id);
  }
  await assertCanEditEmployees(user, [...new Set(req.assignments.map((a) => a.employee_id))]);

  const violations = validateProposal(
    input,
    req.assignments.map((a) => ({ employeeId: a.employee_id, day: dayIndex.get(a.date)!, shiftId: a.shift_id })),
  );
  if (violations.length > 0) {
    const sample = violations.slice(0, 3).map((v) => v.message).join('; ');
    throw new AppError(`Phương án không còn hợp lệ do dữ liệu đã thay đổi (${sample}). Vui lòng tạo lại phương án.`, 409);
  }

  // O thuoc thang khoa cong da nam trong fixedKeys -> khong bao gio bi ghi
  const writes = diffWrites(run, proposal);
  if (writes.length > 0) await transaction((conn) => writeBatch(writes, conn));
  return {
    written: writes.length,
    shifts: writes.filter((w) => w.value !== 'off').length,
    days_off: writes.filter((w) => w.value === 'off').length,
  };
}
