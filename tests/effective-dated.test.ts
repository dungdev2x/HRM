import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  applyChangeSet,
  buildChangeSet,
  daysBetween,
  detectConflicts,
  diffSnapshots,
  isEmployedAsOf,
  legacyHistoryChangeSet,
  rebaseChangeSet,
  reconstructAsOf,
  selectDueChanges,
  snapshotOf,
} from '../src/lib/effective-dated';
import type { ChangeEvent, ChangeSet, EmployeeChangeStatus, TrackedSnapshot } from '../src/types/employee-change';

const SALES = 1;
const MARKETING = 2;
const IT = 3;
const STAFF = 10;
const LEAD = 11;
const HEAD = 12;

/** Ho so hien tai (hom nay = 2026-12-02): Marketing, truong nhom, luong 18tr */
const current: TrackedSnapshot = snapshotOf({
  department_id: MARKETING,
  position_id: LEAD,
  manager_id: 5,
  base_salary: '18000000.00',
  insurance_salary: null,
  employment_type: 'full_time',
  status: 'active',
});

let seq = 0;
function ev(key: string, effective_date: string, status: EmployeeChangeStatus, changes: ChangeSet): ChangeEvent {
  return { key, effective_date, status, changes, seq: ++seq };
}

/** Lich su: vao Kinh doanh 15tr -> 01/03/2025 len luong 16tr -> 01/01/2026 chuyen Marketing + 18tr -> 01/06/2026 len truong nhom */
const history: ChangeEvent[] = [
  ev('h1', '2025-03-01', 'applied', { base_salary: { from: 15_000_000, to: 16_000_000 } }),
  ev('c1', '2026-01-01', 'applied', { department_id: { from: SALES, to: MARKETING }, base_salary: { from: 16_000_000, to: 18_000_000 } }),
  ev('c2', '2026-06-01', 'applied', { position_id: { from: STAFF, to: LEAD } }),
  // Quyet dinh da huy khong anh huong
  ev('c3', '2026-03-01', 'cancelled', { department_id: { from: MARKETING, to: IT } }),
];

/** Tuong lai: 01/01/2027 bo nhiem truong phong + 25tr; 01/03/2027 dieu chuyen sang CNTT */
const future: ChangeEvent[] = [
  ev('c4', '2027-01-01', 'scheduled', { position_id: { from: LEAD, to: HEAD }, base_salary: { from: 18_000_000, to: 25_000_000 } }),
  ev('c5', '2027-03-01', 'scheduled', { department_id: { from: MARKETING, to: IT } }),
];

const all = [...history, ...future];

describe('reconstructAsOf - xem lai qua khu', () => {
  it('hom nay = ho so hien tai (bo qua quyet dinh dang cho va da huy)', () => {
    assert.deepEqual(reconstructAsOf(current, all, '2026-12-02'), current);
  });

  it('hoan tac nhieu thay doi theo thu tu moi nhat truoc', () => {
    const s = reconstructAsOf(current, all, '2025-12-31');
    assert.equal(s.department_id, SALES);
    assert.equal(s.position_id, STAFF);
    assert.equal(s.base_salary, 16_000_000);
    assert.equal(s.manager_id, 5, 'truong khong co thay doi giu nguyen');
  });

  it('dung ngay hieu luc da tinh thay doi do', () => {
    assert.equal(reconstructAsOf(current, all, '2026-01-01').department_id, MARKETING);
    assert.equal(reconstructAsOf(current, all, '2026-05-31').position_id, STAFF);
    assert.equal(reconstructAsOf(current, all, '2026-06-01').position_id, LEAD);
  });

  it('truoc moi thay doi: ve gia tri ban dau', () => {
    const s = reconstructAsOf(current, all, '2024-01-01');
    assert.equal(s.base_salary, 15_000_000);
    assert.equal(s.department_id, SALES);
  });

  it('thu tu su kien dau vao khong anh huong ket qua', () => {
    const shuffled = [...all].reverse();
    assert.deepEqual(reconstructAsOf(current, shuffled, '2025-06-01'), reconstructAsOf(current, all, '2025-06-01'));
  });
});

describe('reconstructAsOf - xem du kien tuong lai', () => {
  it('ap dung quyet dinh dang cho co hieu luc truoc hoac dung ngay xem', () => {
    const jan = reconstructAsOf(current, all, '2027-01-01');
    assert.equal(jan.position_id, HEAD);
    assert.equal(jan.base_salary, 25_000_000);
    assert.equal(jan.department_id, MARKETING, 'dieu chuyen 01/03 chua hieu luc');

    const mar = reconstructAsOf(current, all, '2027-03-15');
    assert.equal(mar.department_id, IT);
    assert.equal(mar.position_id, HEAD);
  });

  it('ngay truoc khi hieu luc: chua thay doi', () => {
    assert.deepEqual(reconstructAsOf(current, all, '2026-12-31'), current);
  });

  it('diffSnapshots liet ke dung truong khac biet so voi hom nay', () => {
    const diff = diffSnapshots(reconstructAsOf(current, all, '2027-03-15'), current);
    assert.deepEqual(
      diff.map((d) => d.field),
      ['department_id', 'position_id', 'base_salary'],
    );
    assert.deepEqual(diff[0], { field: 'department_id', from: IT, to: MARKETING });
  });
});

describe('buildChangeSet / rebaseChangeSet', () => {
  it('chi giu truong thuc su thay doi, chuan hoa so', () => {
    const cs = buildChangeSet(current, { department_id: String(MARKETING), base_salary: '20000000', manager_id: '' });
    assert.deepEqual(cs, { base_salary: { from: 18_000_000, to: 20_000_000 }, manager_id: { from: 5, to: null } });
  });

  it('rebase cap nhat from theo gia tri thuc te luc ap dung va bo truong da dat gia tri dich', () => {
    const cs: ChangeSet = { base_salary: { from: 18_000_000, to: 25_000_000 }, department_id: { from: SALES, to: MARKETING } };
    assert.deepEqual(rebaseChangeSet(cs, current), { base_salary: { from: 18_000_000, to: 25_000_000 } });
    const raised = { ...current, base_salary: 20_000_000 };
    assert.deepEqual(rebaseChangeSet(cs, raised).base_salary, { from: 20_000_000, to: 25_000_000 });
  });
});

describe('detectConflicts', () => {
  it('trung truong + trung ngay voi quyet dinh dang cho -> xung dot', () => {
    const conflicts = detectConflicts(all, { effective_date: '2027-01-01', changes: { base_salary: { from: 18_000_000, to: 30_000_000 } } });
    assert.equal(conflicts.length, 1);
    assert.equal(conflicts[0].key, 'c4');
    assert.equal(conflicts[0].reason, 'same_day_scheduled');
  });

  it('khac truong hoac khac ngay -> khong xung dot', () => {
    assert.equal(detectConflicts(all, { effective_date: '2027-01-01', changes: { manager_id: { from: 5, to: 7 } } }).length, 0);
    assert.equal(detectConflicts(all, { effective_date: '2027-01-02', changes: { base_salary: { from: 1, to: 2 } } }).length, 0);
  });

  it('quyet dinh da huy khong gay xung dot', () => {
    assert.equal(detectConflicts(all, { effective_date: '2026-03-01', changes: { department_id: { from: MARKETING, to: IT } } })
      .filter((c) => c.key === 'c3').length, 0);
  });

  it('quyet dinh lui ngay de len thay doi da ap dung sau do -> xung dot', () => {
    const conflicts = detectConflicts(all, { effective_date: '2026-05-01', changes: { position_id: { from: STAFF, to: HEAD } } });
    assert.deepEqual(conflicts.map((c) => [c.key, c.reason]), [['c2', 'later_applied']]);
  });
});

describe('ap dung quyet dinh den han (idempotent)', () => {
  interface Row {
    id: number;
    status: EmployeeChangeStatus;
    effective_date: string;
    changes: ChangeSet;
  }

  /** Mo phong tac vu hang ngay tren du lieu trong bo nho (giong applyDueEmployeeChanges) */
  function runJob(state: { employee: TrackedSnapshot; changes: Row[] }, today: string): number {
    let applied = 0;
    for (const due of selectDueChanges(state.changes, today)) {
      const row = state.changes.find((c) => c.id === due.id)!;
      if (row.status !== 'scheduled') continue; // khoa + kiem tra lai trang thai trong transaction
      const rebased = rebaseChangeSet(row.changes, state.employee);
      state.employee = applyChangeSet(state.employee, rebased);
      row.changes = rebased;
      row.status = 'applied';
      applied++;
    }
    return applied;
  }

  it('chi ap dung quyet dinh den han, chay lai khong ap dung trung', () => {
    const state = {
      employee: { ...current },
      changes: [
        { id: 1, status: 'scheduled' as const, effective_date: '2027-01-01', changes: { base_salary: { from: 18_000_000, to: 25_000_000 } } },
        { id: 2, status: 'scheduled' as const, effective_date: '2027-03-01', changes: { department_id: { from: MARKETING, to: IT } } },
        { id: 3, status: 'cancelled' as const, effective_date: '2026-12-01', changes: { status: { from: 'active', to: 'resigned' } } },
      ] as Row[],
    };
    assert.equal(runJob(state, '2027-01-01'), 1);
    assert.equal(state.employee.base_salary, 25_000_000);
    assert.equal(state.employee.department_id, MARKETING);
    assert.equal(state.employee.status, 'active', 'quyet dinh da huy khong duoc ap dung');

    const snapshot = { ...state.employee };
    assert.equal(runJob(state, '2027-01-01'), 0, 'chay lai cung ngay khong ap dung gi them');
    assert.deepEqual(state.employee, snapshot);

    assert.equal(runJob(state, '2027-03-05'), 1, 'chay bu sau nhieu ngay van ap dung quyet dinh qua han');
    assert.equal(state.employee.department_id, IT);
    assert.equal(runJob(state, '2027-03-06'), 0);
  });

  it('sau khi ap dung, dung lai qua khu van chinh xac nho from da rebase', () => {
    const state = {
      employee: { ...current, base_salary: 20_000_000 }, // luong da doi ngoai quyet dinh sau khi len lich
      changes: [{ id: 1, status: 'scheduled' as const, effective_date: '2027-01-01', changes: { base_salary: { from: 18_000_000, to: 25_000_000 } } }] as Row[],
    };
    runJob(state, '2027-01-01');
    const events: ChangeEvent[] = state.changes.map((c) => ({ key: `c${c.id}`, effective_date: c.effective_date, status: c.status, changes: c.changes, seq: c.id }));
    assert.equal(reconstructAsOf(state.employee, events, '2026-12-31').base_salary, 20_000_000);
  });
});

describe('tien ich khac', () => {
  it('isEmployedAsOf: truoc ngay vao lam / sau ngay nghi viec', () => {
    const emp = { hire_date: '2024-05-01', termination_date: '2026-10-31' };
    const resigned = { ...current, status: 'resigned' };
    assert.equal(isEmployedAsOf(emp, resigned, '2024-04-30'), false);
    assert.equal(isEmployedAsOf(emp, resigned, '2025-01-01'), true, 'xem qua khu: luc do chua nghi');
    assert.equal(isEmployedAsOf(emp, resigned, '2026-10-31'), false);
    assert.equal(isEmployedAsOf({ hire_date: '2024-05-01', termination_date: null }, current, '2030-01-01'), true);
  });

  it('legacyHistoryChangeSet: bo dong tiep nhan va truong thieu gia tri cu', () => {
    assert.deepEqual(
      legacyHistoryChangeSet({ change_type: 'hire', from_department_id: null, to_department_id: 1, from_position_id: null, to_position_id: 2, old_salary: null, new_salary: 1 }),
      {},
    );
    assert.deepEqual(
      legacyHistoryChangeSet({ change_type: 'transfer', from_department_id: 1, to_department_id: 2, from_position_id: 3, to_position_id: 3, old_salary: '1000.00', new_salary: null }),
      { department_id: { from: 1, to: 2 } },
    );
  });

  it('daysBetween', () => {
    assert.equal(daysBetween('2026-12-02', '2027-01-01'), 30);
    assert.equal(daysBetween('2027-01-01', '2026-12-02'), -30);
  });
});
