/**
 * BO XEP CA TU DONG THEO LUAT LAO DONG
 *
 * Giai thuat 3 pha:
 *  1. XAY DUNG THAM LAM (greedy) - "o kho nhat truoc" (most-constrained slot first):
 *     moi buoc chon luot ca (ngay, ca) con thieu co IT ung vien hop le nhat, roi gan cho ung vien
 *     co chi phi bien nho nhat (it gio nhat so voi muc tieu, cong bang dem/cuoi tuan, it thay doi).
 *  2. QUAY LUI CO GIOI HAN (bounded backtracking): neu 1 luot ca khong con ung vien, thu "nhuong cho":
 *     go 1 ca cua nguoi dang bi chan (vd vi vuot gio / thieu nghi), gan nguoi do vao luot ca nay,
 *     roi lap lai (de quy, toi da 2 tang) cho luot ca vua bi go. Tong so lan thu bi gioi han.
 *  3. TIM KIEM CUC BO (local search, luyen kim mo phong): lap ngau nhien cac buoc
 *     chuyen ca sang nguoi khac / doi ca trong ngay / doi ngay giua 2 nguoi / lap cho trong,
 *     moi buoc deu giu rang buoc cung; nhan buoc tot hon (va doi khi buoc kem hon mot chut de thoat
 *     cuc tri dia phuong), luon giu lai phuong an tot nhat. Dung khi het so vong / het thoi gian / hoi tu.
 *
 * Rang buoc cung khong bao gio bi vi pham boi phuong an (kiem tra truoc moi lan gan - Schedule.blockReason).
 */
import { buildModel, findHardViolations, OFF, Schedule, type Model } from './model';
import { computeCost, marginalCost } from './objective';
import { createRng, randInt, shuffled } from './random';
import { dayLabel } from './time';
import type {
  AssignmentCell,
  BlockReason,
  EmployeeStat,
  SolverInput,
  SolverResult,
  SolverScore,
  SolverStats,
  UnmetDemand,
} from './types';

export function solveSchedule(input: SolverInput): SolverResult {
  const t0 = Date.now();
  const m = buildModel(input);
  const rng = createRng(m.opts.seed);
  const { E, D, S } = m;

  // Thu tu ngau nhien (theo seed) de pha the hoa - khac seed cho phuong an khac
  const empOrder = shuffled(Array.from({ length: E }, (_, i) => i), rng);
  const empRank = new Int32Array(E);
  empOrder.forEach((e, r) => (empRank[e] = r));
  const slotRank = new Int32Array(D * S);
  shuffled(Array.from({ length: D * S }, (_, i) => i), rng).forEach((k, r) => (slotRank[k] = r));

  const sched = new Schedule(m);
  const need = new Int32Array(D * S);
  for (let d = 0; d < D; d++) {
    for (let s = 0; s < S; s++) {
      let have = 0;
      for (let e = 0; e < E; e++) if (sched.get(e, d) === s) have++;
      need[d * S + s] = Math.max(0, m.demand[d * S + s] - have);
    }
  }

  /** Ung vien tot nhat cho luot ca (d, s), bo qua `exclude` */
  const bestCandidate = (d: number, s: number, exclude?: Set<number>): number => {
    let best = -1;
    let bestCost = Infinity;
    for (let e = 0; e < E; e++) {
      if (exclude?.has(e) || !sched.canAssign(e, d, s)) continue;
      const c = marginalCost(m, sched.grid, sched.hours, e, d, s) + empRank[e] * 1e-6;
      if (c < bestCost) {
        bestCost = c;
        best = e;
      }
    }
    return best;
  };

  /* ---------------- Pha 1 + 2: tham lam + quay lui co gioi han ---------------- */
  let budget = m.opts.backtrackBudget;
  let backtracks = 0;

  /**
   * Thu lap luot ca (d, s) bang cach nhuong cho: go 1 ca (d2, s2) cua nguoi e, gan e vao (d, s),
   * roi lap lai (d2, s2) bang nguoi khac (de quy toi da `depth` tang). That bai -> hoan tac.
   */
  const repair = (d: number, s: number, depth: number, banned: Set<number>): boolean => {
    for (const e of empOrder) {
      if (banned.has(e)) continue;
      const reason = sched.blockReason(e, d, s);
      if (reason === null || reason === 'fixed' || reason === 'leave' || reason === 'unavailable') continue;
      const days = reason === 'busy' ? [d] : Array.from({ length: D }, (_, x) => x).filter((x) => x !== d);
      for (const d2 of days) {
        const s2 = sched.get(e, d2);
        if (s2 === OFF || m.fixedMask[e * D + d2]) continue;
        if (budget-- <= 0) return false;
        backtracks++;
        sched.set(e, d2, OFF);
        if (!sched.canAssign(e, d, s)) {
          sched.set(e, d2, s2);
          continue;
        }
        sched.set(e, d, s);
        const nextBanned = new Set(banned).add(e);
        const sub = bestCandidate(d2, s2, nextBanned);
        if (sub >= 0) {
          sched.set(sub, d2, s2);
          return true;
        }
        if (depth > 1 && repair(d2, s2, depth - 1, nextBanned)) return true;
        sched.set(e, d, OFF);
        sched.set(e, d2, s2);
      }
    }
    return false;
  };

  const open = new Set<number>();
  for (let k = 0; k < D * S; k++) if (need[k] > 0) open.add(k);
  while (open.size > 0) {
    // Chon luot ca co it ung vien nhat (most-constrained first)
    let pick = -1;
    let pickCount = Infinity;
    for (const k of open) {
      const d = Math.floor(k / S);
      const s = k % S;
      let count = 0;
      // Dung dem som khi da nhieu hon luot ca tot nhat hien tai (khong the thang)
      for (let e = 0; e < E && count <= pickCount; e++) if (sched.canAssign(e, d, s)) count++;
      const better =
        count < pickCount ||
        (count === pickCount && (need[k] > need[pick] || (need[k] === need[pick] && slotRank[k] < slotRank[pick])));
      if (better) {
        pick = k;
        pickCount = count;
      }
    }
    const d = Math.floor(pick / S);
    const s = pick % S;
    const e = pickCount > 0 ? bestCandidate(d, s) : -1;
    if (e >= 0) sched.set(e, d, s);
    else if (!repair(d, s, 2, new Set())) {
      open.delete(pick); // khong the lap -> ghi nhan thieu, pha 3 se thu lai
      continue;
    }
    if (--need[pick] === 0) open.delete(pick);
  }

  /* ---------------- Pha 3: tim kiem cuc bo ---------------- */
  const initialCost = computeCost(m, sched.grid).total;
  let cost = initialCost;
  let best = Int16Array.from(sched.grid);
  let bestCost = cost;
  let it = 0;
  let accepted = 0;
  let improvements = 0;
  let lastImprove = 0;
  let stoppedBy: SolverStats['stoppedBy'] = 'iterations';
  const stall = Math.max(1500, Math.floor(m.opts.maxIterations / 4));
  const T0 = 2;
  const isFree = (e: number, d: number): boolean => !m.fixedMask[e * D + d];
  const unmetSlots = (): number[] => {
    const covered = new Int32Array(D * S);
    for (let e = 0; e < E; e++) for (let d = 0; d < D; d++) if (sched.get(e, d) !== OFF) covered[d * S + sched.get(e, d)]++;
    const out: number[] = [];
    for (let k = 0; k < D * S; k++) if (m.demand[k] > covered[k]) out.push(k);
    return out;
  };

  /** Chon ngau nhien 1 o dang co ca va khong co dinh */
  const randomAssigned = (): [number, number] | null => {
    for (let tries = 0; tries < 12; tries++) {
      const e = randInt(rng, E);
      const d = randInt(rng, D);
      if (isFree(e, d) && sched.get(e, d) !== OFF) return [e, d];
    }
    return null;
  };

  if (E > 0 && D > 0 && S > 0) {
    for (; it < m.opts.maxIterations; it++) {
      if ((it & 127) === 0 && Date.now() - t0 > m.opts.timeLimitMs) {
        stoppedBy = 'time';
        break;
      }
      if (it - lastImprove > stall) {
        stoppedBy = 'converged';
        break;
      }
      const undo: [number, number, number][] = [];
      const set = (e: number, d: number, s: number): void => {
        undo.push([e, d, sched.get(e, d)]);
        sched.set(e, d, s);
      };
      const revert = (): void => {
        for (let k = undo.length - 1; k >= 0; k--) sched.set(undo[k][0], undo[k][1], undo[k][2]);
      };
      const r = rng();
      let moved = false;
      if (r < 0.1 && bestCost >= m.opts.weights.unmet) {
        // (a) Lap cho trong: thu lai cac luot ca con thieu (sau khi lich da thay doi co the da kha thi)
        for (const k of unmetSlots()) {
          const e = bestCandidate(Math.floor(k / S), k % S);
          if (e >= 0) {
            set(e, Math.floor(k / S), k % S);
            moved = true;
          }
        }
      } else if (r < 0.55) {
        // (b) Chuyen ca: ca cua e1 ngay d chuyen cho e2 dang nghi ngay d
        const cell = randomAssigned();
        if (cell) {
          const [e1, d] = cell;
          const s = sched.get(e1, d);
          const e2 = randInt(rng, E);
          if (e2 !== e1 && sched.get(e2, d) === OFF && sched.canAssign(e2, d, s)) {
            set(e1, d, OFF);
            set(e2, d, s);
            moved = true;
          }
        }
      } else if (r < 0.8) {
        // (c) Doi ca trong ngay: e1 (ca s1) <-> e2 (ca s2)
        const cell = randomAssigned();
        if (cell) {
          const [e1, d] = cell;
          const e2 = randInt(rng, E);
          const s1 = sched.get(e1, d);
          const s2 = sched.get(e2, d);
          if (e2 !== e1 && isFree(e2, d) && s2 !== OFF && s2 !== s1) {
            set(e1, d, OFF);
            set(e2, d, OFF);
            if (sched.canAssign(e1, d, s2)) {
              set(e1, d, s2);
              if (sched.canAssign(e2, d, s1)) {
                set(e2, d, s1);
                moved = true;
              }
            }
            if (!moved) revert();
          }
        }
      } else {
        // (d) Doi ngay: e1 lam (d1, s) nghi d2; e2 lam (d2, s) nghi d1 -> hoan doi cho nhau
        const cell = randomAssigned();
        if (cell) {
          const [e1, d1] = cell;
          const s = sched.get(e1, d1);
          const e2 = randInt(rng, E);
          if (e2 !== e1 && sched.get(e2, d1) === OFF) {
            const start = randInt(rng, D);
            for (let k = 0; k < D && !moved; k++) {
              const d2 = (start + k) % D;
              if (d2 === d1 || sched.get(e2, d2) !== s || !isFree(e2, d2) || sched.get(e1, d2) !== OFF) continue;
              set(e1, d1, OFF);
              set(e2, d2, OFF);
              if (sched.canAssign(e1, d2, s)) {
                set(e1, d2, s);
                if (sched.canAssign(e2, d1, s)) {
                  set(e2, d1, s);
                  moved = true;
                }
              }
              if (!moved) {
                revert();
                undo.length = 0;
              }
            }
          }
        }
      }
      if (!moved) continue;
      const next = computeCost(m, sched.grid).total;
      const delta = next - cost;
      const T = T0 * (1 - it / m.opts.maxIterations);
      if (delta <= 0 || (T > 0 && rng() < Math.exp(-delta / T))) {
        cost = next;
        accepted++;
        if (cost < bestCost - 1e-9) {
          bestCost = cost;
          best = Int16Array.from(sched.grid);
          improvements++;
          lastImprove = it;
        }
      } else revert();
    }
  }

  const final = new Schedule(m, best);
  return buildResult(m, final, {
    iterations: it,
    acceptedMoves: accepted,
    improvements,
    backtracks,
    elapsedMs: Date.now() - t0,
    stoppedBy,
    initialCost,
    finalCost: bestCost,
  });
}

/* ------------------------------------------------------------------ */
/* Tong hop ket qua + giai thich                                       */
/* ------------------------------------------------------------------ */

const fmt = (n: number): string => (Number.isInteger(n) ? String(n) : n.toFixed(1));

function reasonText(reason: BlockReason, m: Model): string {
  const o = m.opts;
  switch (reason) {
    case 'fixed':
      return 'đang có ô lịch cố định (tháng đã khóa công hoặc giữ ca điều chỉnh)';
    case 'leave':
      return 'nghỉ phép';
    case 'unavailable':
      return 'không thể làm việc ngày này';
    case 'busy':
      return 'đã được xếp ca khác trong ngày';
    case 'hours':
      return `sẽ vượt ${fmt(o.maxWeeklyHours)} giờ/tuần`;
    case 'rest':
      return `không đủ ${fmt(o.minRestHours)} giờ nghỉ giữa hai ca`;
    case 'consecutive':
      return `sẽ làm quá ${o.maxConsecutiveDays} ngày liên tiếp`;
    case 'daysOff':
      return `cần giữ tối thiểu ${o.minDaysOffPerWeek} ngày nghỉ/tuần`;
  }
}

function buildResult(m: Model, sched: Schedule, stats: SolverStats): SolverResult {
  const { E, D, S } = m;
  const assignments: AssignmentCell[] = [];
  const employees: EmployeeStat[] = [];
  const covered = new Int32Array(D * S);
  let changes = 0;
  for (let e = 0; e < E; e++) {
    const st: EmployeeStat = { employeeId: m.employees[e].id, hours: 0, shifts: 0, nights: 0, weekends: 0, daysOff: 0, changes: 0 };
    for (let d = 0; d < D; d++) {
      const i = e * D + d;
      const s = sched.grid[i];
      const changed = s !== m.current[i];
      if (changed) {
        st.changes++;
        changes++;
      }
      assignments.push({
        employeeId: m.employees[e].id,
        day: d,
        shiftId: s === OFF ? null : m.shifts[s].id,
        fixed: Boolean(m.fixedMask[i]),
        changed,
      });
      if (s === OFF) {
        st.daysOff++;
        continue;
      }
      covered[d * S + s]++;
      st.shifts++;
      st.hours += m.shifts[s].hours;
      if (m.shifts[s].isNight) st.nights++;
      if (m.weekend[d]) st.weekends++;
    }
    employees.push(st);
  }

  // Luot ca chua du nguoi + ly do
  const unmet: UnmetDemand[] = [];
  for (let d = 0; d < D; d++) {
    for (let s = 0; s < S; s++) {
      const required = m.demand[d * S + s];
      const assigned = covered[d * S + s];
      if (assigned >= required) continue;
      const counts = new Map<BlockReason, number>();
      let others = 0;
      for (let e = 0; e < E; e++) {
        if (sched.get(e, d) === s) continue;
        others++;
        // Nguoi dang lam ca khac trong ngay: xet ly do "neu bo ca do" de giai thich sau hon thi phuc tap;
        // giu ly do truc tiep cho de hieu
        const reason = sched.blockReason(e, d, s) ?? 'busy';
        counts.set(reason, (counts.get(reason) ?? 0) + 1);
      }
      const reasons = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([reason, count]) => ({ reason, count }));
      const missing = required - assigned;
      const head = `Thiếu ${missing} người ca ${m.shifts[s].name} ${dayLabel(m.days[d])}`;
      let detail: string;
      if (others === 0) detail = 'không còn nhân viên nào khác trong phạm vi xếp ca';
      else if (reasons.length === 1) detail = `${others} nhân viên còn lại đều ${reasonText(reasons[0].reason, m)}`;
      else detail = reasons.map((r) => `${r.count} nhân viên ${reasonText(r.reason, m)}`).join(', ');
      unmet.push({ day: d, shiftId: m.shifts[s].id, required, assigned, missing, reasons, message: `${head}: ${detail}.` });
    }
  }

  const violations = findHardViolations(m, sched.grid);
  const breakdown = computeCost(m, sched.grid);

  let required = 0;
  let filled = 0;
  for (let k = 0; k < D * S; k++) {
    required += m.demand[k];
    filled += Math.min(m.demand[k], covered[k]);
  }

  // Chi so cong bang = 1 - Σ|gio_e - phan_chia_ly_tuong_e| / (2 * tong gio)  (0..100%)
  const totalHours = employees.reduce((a, x) => a + x.hours, 0);
  const sumAvail = m.availDays.reduce((a, b) => a + b, 0) || 1;
  const absDev = employees.reduce((a, x, e) => a + Math.abs(x.hours - (totalHours * m.availDays[e]) / sumAvail), 0);
  const fairnessPct = totalHours > 0 ? Math.max(0, Math.round((1 - absDev / (2 * totalHours)) * 1000) / 10) : 100;

  const active = employees.filter((_, e) => m.availDays[e] > 0);
  const range = (f: (x: EmployeeStat) => number): [number, number] =>
    active.length ? [Math.min(...active.map(f)), Math.max(...active.map(f))] : [0, 0];
  const [hoursMin, hoursMax] = range((x) => x.hours);
  const [nightMin, nightMax] = range((x) => x.nights);
  const [weekendMin, weekendMax] = range((x) => x.weekends);

  const score: SolverScore = {
    breakdown,
    required,
    filled,
    coveragePct: required > 0 ? Math.round((filled / required) * 1000) / 10 : 100,
    fairnessPct,
    hoursMin,
    hoursMax,
    nightMin,
    nightMax,
    weekendMin,
    weekendMax,
    hardOk: violations.length === 0,
    changes,
  };

  // Giai thich tong the
  const explanations: string[] = [];
  const o = m.opts;
  let personDays = 0;
  let capacityHours = 0;
  const maxShiftHours = Math.max(0, ...m.shifts.map((s) => s.hours));
  for (let e = 0; e < E; e++) {
    let free = 0;
    for (let d = 0; d < D; d++) if (!m.blocked[e * D + d]) free++;
    const days = Math.min(free, D - o.minDaysOffPerWeek, o.maxConsecutiveDays);
    personDays += days;
    capacityHours += Math.min(o.maxWeeklyHours, days * maxShiftHours);
  }
  let demandHours = 0;
  for (let d = 0; d < D; d++) for (let s = 0; s < S; s++) demandHours += m.demand[d * S + s] * m.shifts[s].hours;
  if (required > personDays) {
    explanations.push(
      `Tổng nhu cầu ${required} lượt ca, nhưng ${E} nhân viên chỉ có tối đa ${personDays} lượt (đã trừ nghỉ phép và ngày nghỉ bắt buộc trong tuần).`,
    );
  } else if (demandHours > capacityHours + 1e-9) {
    explanations.push(
      `Tổng nhu cầu ${fmt(demandHours)} giờ vượt khả năng tối đa ${fmt(capacityHours)} giờ của ${E} nhân viên (mỗi người tối đa ${fmt(o.maxWeeklyHours)} giờ/tuần).`,
    );
  }
  for (const u of unmet) explanations.push(u.message);
  for (const v of violations) explanations.push(`Ô cố định đã vi phạm sẵn: ${v.message}.`);
  if (stats.stoppedBy === 'time') explanations.push('Bộ giải dừng do hết thời gian cho phép; phương án có thể chưa tối ưu hoàn toàn.');

  return {
    assignments,
    unmet,
    employees,
    score,
    violations,
    explanations,
    stats,
    options: m.opts,
  };
}

/**
 * Kiem tra 1 phuong an do client gui len (truoc khi ghi DB): tra ve cac vi pham do phuong an gay ra.
 * `proposal` = ca cua cac o khong co dinh; o co dinh luon lay theo `fixed`.
 */
export function validateProposal(input: SolverInput, proposal: { employeeId: number; day: number; shiftId: number | null }[]) {
  const m = buildModel(input);
  const sched = new Schedule(m);
  const empIndex = new Map(m.employees.map((e, i) => [e.id, i]));
  for (const p of proposal) {
    const e = empIndex.get(p.employeeId);
    if (e === undefined || p.day < 0 || p.day >= m.D || m.fixedMask[e * m.D + p.day]) continue;
    const s = p.shiftId === null ? OFF : m.shiftIndex.get(p.shiftId);
    if (s === undefined) continue;
    sched.set(e, p.day, s);
  }
  return findHardViolations(m, sched.grid).filter((v) => v.attributable);
}
