import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { solveSchedule, validateProposal } from '../src/lib/scheduling';
import { isNightShift, restHoursBetween } from '../src/lib/scheduling/time';
import type { SolverEmployee, SolverInput, SolverResult, SolverShift } from '../src/lib/scheduling';

/** Tuan 07/12/2026 (Thu 2) -> 13/12/2026 (Chu nhat) */
const DAYS = ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13'];

const MORNING: SolverShift = { id: 1, name: 'Sáng', start: '06:00', end: '14:00', hours: 8 };
const AFTERNOON: SolverShift = { id: 2, name: 'Chiều', start: '14:00', end: '22:00', hours: 8 };
const NIGHT: SolverShift = { id: 3, name: 'Đêm', start: '22:00', end: '06:00', hours: 8 };

const staff = (n: number): SolverEmployee[] => Array.from({ length: n }, (_, i) => ({ id: i + 1, name: `NV${i + 1}` }));

/** Nhu cau dong deu: moi ca moi ngay `count` nguoi */
const uniformDemand = (shifts: SolverShift[], count: number) =>
  shifts.flatMap((s) => DAYS.map((_, day) => ({ shiftId: s.id, day, count })));

const base = (over: Partial<SolverInput> = {}): SolverInput => ({
  days: DAYS,
  employees: staff(6),
  shifts: [MORNING, AFTERNOON, NIGHT],
  demand: uniformDemand([MORNING, AFTERNOON, NIGHT], 1),
  options: { seed: 7, maxIterations: 3000, timeLimitMs: 60_000 },
  ...over,
});

const shiftOf = (r: SolverResult, employeeId: number, day: number) =>
  r.assignments.find((a) => a.employeeId === employeeId && a.day === day)?.shiftId ?? null;

/** Kiem tra doc lap (khong dung code cua bo giai) moi rang buoc cung */
function assertHardConstraints(input: SolverInput, r: SolverResult, opts = { maxHours: 48, minRest: 12, maxConsec: 6 }): void {
  const byId = new Map(input.shifts.map((s) => [s.id, s]));
  for (const emp of input.employees) {
    let hours = 0;
    let run = emp.previous?.consecutiveDays ?? 0;
    let prev: { day: number; shift: SolverShift } | null = null;
    if (emp.previous?.lastShiftId) prev = { day: -1, shift: byId.get(emp.previous.lastShiftId)! };
    for (let d = 0; d < DAYS.length; d++) {
      const sid = shiftOf(r, emp.id, d);
      if (sid === null) {
        run = 0;
        continue;
      }
      const shift = byId.get(sid)!;
      hours += shift.hours;
      run++;
      assert.ok(run <= opts.maxConsec, `${emp.name} lam ${run} ngay lien tiep`);
      if (prev) assert.ok(restHoursBetween(prev.shift, prev.day, shift, d) >= opts.minRest, `${emp.name} thieu nghi truoc ngay ${d}`);
      prev = { day: d, shift };
    }
    assert.ok(hours <= opts.maxHours, `${emp.name} lam ${hours} gio`);
  }
}

describe('scheduling/time', () => {
  it('nghi giua ca tinh dung khi ca truoc qua dem', () => {
    // Dem T2 22:00 -> 06:00 T3; Chieu T3 14:00 => nghi 8 gio
    assert.equal(restHoursBetween(NIGHT, 0, AFTERNOON, 1), 8);
    // Dem T2 -> Dem T3: 06:00 -> 22:00 = 16 gio
    assert.equal(restHoursBetween(NIGHT, 0, NIGHT, 1), 16);
    // Chieu T2 ket thuc 22:00 -> Sang T3 06:00 = 8 gio
    assert.equal(restHoursBetween(AFTERNOON, 0, MORNING, 1), 8);
    // Dem chu nhat tuan truoc (ngay -1) -> Sang thu 2 06:00: chong lan (0 gio)
    assert.equal(restHoursBetween(NIGHT, -1, MORNING, 0), 0);
  });

  it('nhan dien ca dem theo khung 22:00–06:00', () => {
    assert.equal(isNightShift('22:00', '06:00'), true);
    assert.equal(isNightShift('06:00', '14:00'), false);
    assert.equal(isNightShift('18:00', '01:00'), false);
    assert.equal(isNightShift('20:00', '04:00'), true);
  });
});

describe('solveSchedule - rang buoc cung', () => {
  it('khong xep Sang ngay hom sau cho nguoi vua lam Dem (nghi < 12 gio)', () => {
    const input = base({
      employees: staff(2),
      shifts: [MORNING, NIGHT],
      demand: [
        { shiftId: NIGHT.id, day: 0, count: 1 },
        { shiftId: MORNING.id, day: 1, count: 1 },
      ],
    });
    const r = solveSchedule(input);
    const nightWorker = r.assignments.find((a) => a.day === 0 && a.shiftId === NIGHT.id)!.employeeId;
    const morningWorker = r.assignments.find((a) => a.day === 1 && a.shiftId === MORNING.id)!.employeeId;
    assert.notEqual(nightWorker, morningWorker);
    assert.equal(r.unmet.length, 0);
  });

  it('ton trong ca dem cua tuan truoc khi xep thu 2', () => {
    const input = base({
      employees: [
        { id: 1, name: 'A', previous: { lastShiftId: NIGHT.id, consecutiveDays: 1 } },
        { id: 2, name: 'B' },
      ],
      shifts: [MORNING, NIGHT],
      demand: [{ shiftId: MORNING.id, day: 0, count: 2 }],
    });
    const r = solveSchedule(input);
    assert.equal(shiftOf(r, 1, 0), null);
    assert.equal(shiftOf(r, 2, 0), MORNING.id);
    assert.equal(r.unmet[0]?.missing, 1);
    assert.match(r.unmet[0].message, /không đủ 12 giờ nghỉ/);
  });

  it('khong vuot gioi han gio / tuan', () => {
    const long: SolverShift = { id: 9, name: 'Dài', start: '07:00', end: '19:00', hours: 12 };
    const input = base({ employees: staff(1), shifts: [long], demand: uniformDemand([long], 1) });
    const r = solveSchedule(input);
    assert.equal(r.employees[0].hours, 48);
    assert.equal(r.employees[0].shifts, 4);
    assert.ok(r.unmet.every((u) => u.reasons.some((x) => x.reason === 'hours')));
    assert.ok(r.unmet.some((u) => /vượt 48 giờ\/tuần/.test(u.message)));
  });

  it('gioi han so ngay lam lien tiep (ke ca chuoi tu tuan truoc)', () => {
    const short: SolverShift = { id: 5, name: 'Hành chính', start: '08:00', end: '12:00', hours: 4 };
    const input = base({
      employees: [{ id: 1, name: 'A', previous: { lastShiftId: short.id, consecutiveDays: 4 } }],
      shifts: [short],
      demand: uniformDemand([short], 1),
      options: { seed: 1, maxIterations: 500, minDaysOffPerWeek: 0, maxConsecutiveDays: 6 },
    });
    const r = solveSchedule(input);
    // 4 ngay tuan truoc -> phai co 1 ngay nghi trong 3 ngay dau tuan; toi da 6/7 ngay duoc xep
    assert.ok([0, 1, 2].some((d) => shiftOf(r, 1, d) === null));
    assert.equal(r.employees[0].shifts, 6);
    assertHardConstraints(input, r, { maxHours: 48, minRest: 12, maxConsec: 6 });
    assert.equal(r.violations.length, 0);
  });

  it('moi nguoi co it nhat 1 ngay nghi / tuan', () => {
    const short: SolverShift = { id: 5, name: 'Hành chính', start: '08:00', end: '12:00', hours: 4 };
    const input = base({ employees: staff(1), shifts: [short], demand: uniformDemand([short], 1) });
    const r = solveSchedule(input);
    assert.equal(r.employees[0].shifts, 6);
    assert.equal(r.unmet.length, 1);
    assert.match(r.unmet[0].message, /ngày nghỉ\/tuần|ngày liên tiếp/);
  });

  it('khong bao gio xep vao ngay nghi phep', () => {
    const input = base({ leaves: [{ employeeId: 1, day: 2 }, { employeeId: 2, day: 2 }, { employeeId: 3, day: 2 }] });
    const r = solveSchedule(input);
    for (const id of [1, 2, 3]) assert.equal(shiftOf(r, id, 2), null);
    assertHardConstraints(input, r);
  });

  it('giu nguyen o co dinh (thang khoa cong / ca dieu chinh)', () => {
    const input = base({
      fixed: [
        { employeeId: 1, day: 0, shiftId: NIGHT.id, reason: 'locked' },
        { employeeId: 2, day: 0, shiftId: null, reason: 'locked' },
      ],
    });
    const r = solveSchedule(input);
    assert.equal(shiftOf(r, 1, 0), NIGHT.id);
    assert.equal(shiftOf(r, 2, 0), null);
    assert.ok(r.assignments.find((a) => a.employeeId === 1 && a.day === 0)?.fixed);
  });
});

describe('solveSchedule - muc tieu', () => {
  it('dap ung du nhu cau khi kha thi va can bang gio lam', () => {
    const input = base({ employees: staff(8) });
    const r = solveSchedule(input);
    assert.equal(r.unmet.length, 0);
    assert.equal(r.score.coveragePct, 100);
    assert.equal(r.score.hardOk, true);
    assertHardConstraints(input, r);
    // 21 ca * 8 gio / 8 nguoi: chenh lech toi da 1 ca
    assert.ok(r.score.hoursMax - r.score.hoursMin <= 8, `${r.score.hoursMin}–${r.score.hoursMax}`);
    assert.ok(r.score.fairnessPct >= 90);
  });

  it('truong hop bat kha thi: bao cao luot thieu kem giai thich', () => {
    const input = base({ employees: staff(2), demand: uniformDemand([MORNING, AFTERNOON, NIGHT], 2) });
    const r = solveSchedule(input);
    assert.ok(r.unmet.length > 0);
    assert.ok(r.score.coveragePct < 100);
    assert.ok(r.explanations.some((x) => /^Tổng nhu cầu/.test(x)));
    for (const u of r.unmet) {
      assert.match(u.message, /^Thiếu \d+ người ca .+ (Thứ \d|Chủ nhật) \(\d{2}\/\d{2}\): .+\.$/);
      assert.ok(u.reasons.length > 0);
    }
    // Du thieu nguoi, phuong an van khong vi pham rang buoc cung
    assertHardConstraints(input, r);
    assert.equal(r.violations.length, 0);
  });

  it('uu tien giu lich hien tai khi khong can thay doi', () => {
    const current = staff(6).flatMap((e, i) =>
      DAYS.map((_, day) => ({ employeeId: e.id, day, shiftId: day < 5 && i < 3 ? [MORNING, AFTERNOON, NIGHT][i].id : null })),
    );
    // Nhu cau dung bang lich hien tai: T2-T6 moi ca 1 nguoi
    const demand = [MORNING, AFTERNOON, NIGHT].flatMap((s) => [0, 1, 2, 3, 4].map((day) => ({ shiftId: s.id, day, count: 1 })));
    const r = solveSchedule(base({ current, demand, options: { seed: 3, maxIterations: 3000, fairness: false, weights: { balance: 0 } } }));
    assert.equal(r.score.changes, 0);
  });

  it('ton trong ca ua thich khi co the', () => {
    const employees: SolverEmployee[] = [
      { id: 1, name: 'A', preferredShiftIds: [NIGHT.id] },
      { id: 2, name: 'B', preferredShiftIds: [MORNING.id] },
    ];
    const demand = [
      { shiftId: MORNING.id, day: 0, count: 1 },
      { shiftId: NIGHT.id, day: 0, count: 1 },
    ];
    const r = solveSchedule(base({ employees, shifts: [MORNING, NIGHT], demand }));
    assert.equal(shiftOf(r, 1, 0), NIGHT.id);
    assert.equal(shiftOf(r, 2, 0), MORNING.id);
  });

  it('chia deu ca dem khi bat cong bang', () => {
    const input = base({ employees: staff(7), shifts: [MORNING, NIGHT], demand: uniformDemand([MORNING, NIGHT], 1) });
    const r = solveSchedule(input);
    assert.equal(r.unmet.length, 0);
    assert.ok(r.score.nightMax - r.score.nightMin <= 1, `${r.score.nightMin}–${r.score.nightMax}`);
  });
});

describe('solveSchedule - tinh xac dinh', () => {
  it('cung du lieu + cung seed -> cung ket qua', () => {
    const input = base({ employees: staff(9), demand: uniformDemand([MORNING, AFTERNOON, NIGHT], 2) });
    const a = solveSchedule(input);
    const b = solveSchedule(input);
    assert.deepEqual(a.assignments, b.assignments);
    assert.deepEqual(a.score, b.score);
  });

  it('khac seed co the cho phuong an khac nhung van hop le', () => {
    const input = base({ employees: staff(9), demand: uniformDemand([MORNING, AFTERNOON, NIGHT], 2) });
    const r = solveSchedule({ ...input, options: { ...input.options, seed: 99 } });
    assertHardConstraints(input, r);
  });
});

describe('validateProposal', () => {
  it('phat hien phuong an bi sua tay vi pham luat', () => {
    const input = base({ employees: staff(1), leaves: [{ employeeId: 1, day: 3 }] });
    const proposal = DAYS.map((_, day) => ({ employeeId: 1, day, shiftId: MORNING.id }));
    const kinds = new Set(validateProposal(input, proposal).map((v) => v.kind));
    assert.ok(kinds.has('leave'));
    assert.ok(kinds.has('hours'));
    assert.ok(kinds.has('consecutive') || kinds.has('daysOff'));
  });

  it('chap nhan phuong an do bo giai tao ra', () => {
    const input = base({ employees: staff(8) });
    const r = solveSchedule(input);
    assert.deepEqual(validateProposal(input, r.assignments), []);
  });
});
