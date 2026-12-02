import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  LEGAL_DEFAULT_POLICY,
  computeCarryExpiry,
  computeEntitlement,
  computeRollover,
  projectMonthly,
  roundDays,
  type AccrualPolicy,
} from '../src/lib/leave-policy';

function policy(overrides: Partial<AccrualPolicy> = {}): AccrualPolicy {
  return { ...LEGAL_DEFAULT_POLICY, ...overrides };
}

describe('Tham niên (Điều 114 BLLĐ 2019)', () => {
  it('4 năm 11 tháng chưa được cộng, đủ 5 năm được +1 ngày (mốc 31/12 năm trước)', () => {
    const p = policy({ seniority_basis: 'year_start' });
    const almost = computeEntitlement(p, { hire_date: '2021-02-01' }, 2026, '2026-06-01');
    assert.equal(almost.seniorityMonths, 59);
    assert.equal(almost.seniorityBonusDays, 0);
    assert.equal(almost.annualEntitlement, 12);

    const full = computeEntitlement(p, { hire_date: '2021-01-01' }, 2026, '2026-06-01');
    assert.equal(full.seniorityYears, 5);
    assert.equal(full.seniorityBonusDays, 1);
    assert.equal(full.annualEntitlement, 13);
    assert.ok(full.lines.some((l) => l.text.includes('Điều 114') && l.text.includes('+1 ngày')));
  });

  it('10 năm được +2 ngày; bước và số ngày cộng cấu hình được', () => {
    const r = computeEntitlement(policy({ seniority_basis: 'year_start' }), { hire_date: '2015-03-01' }, 2026, '2026-01-10');
    assert.equal(r.seniorityYears, 10);
    assert.equal(r.annualEntitlement, 14);
    const custom = computeEntitlement(policy({ seniority_basis: 'year_start', seniority_step_years: 3, seniority_bonus_days: 0.5, rounding: 'half' }), { hire_date: '2015-03-01' }, 2026, '2026-01-10');
    assert.equal(custom.seniorityBonusDays, 1.5);
    assert.equal(custom.annualEntitlement, 13.5);
  });

  it('theo ngày kỷ niệm: đủ 5 năm giữa năm thì cộng theo tỷ lệ tháng', () => {
    // Vao lam 15/07/2021: het thang 7/2026 moi du 60 thang -> thang 7..12 duoc +1
    const r = computeEntitlement(policy({ seniority_basis: 'anniversary', rounding: 'none' }), { hire_date: '2021-07-15' }, 2026, '2026-12-31');
    assert.equal(r.months[5].bonusDays, 0);
    assert.equal(r.months[6].bonusDays, 1);
    assert.equal(r.annualRaw, 12.5); // (12*6 + 13*6) / 12
    assert.equal(r.annualEntitlement, 12.5);
    const whole = computeEntitlement(policy({ seniority_basis: 'anniversary', rounding: 'whole' }), { hire_date: '2021-07-15' }, 2026, '2026-12-31');
    assert.equal(whole.annualEntitlement, 13);
  });

  it('điều chỉnh thâm niên và nghỉ không lương vượt mức làm thay đổi số năm thâm niên', () => {
    const p = policy({ seniority_basis: 'year_start' });
    const plus = computeEntitlement(p, { hire_date: '2021-02-01', service_adjustment_months: 1 }, 2026, '2026-06-01');
    assert.equal(plus.seniorityBonusDays, 1);
    // Nghi khong luong 40 ngay trong thang 3/2023 (vuot muc 22 ngay) -> thang do bi loai khoi tham nien
    const minus = computeEntitlement(p, { hire_date: '2021-01-01', unpaid_leave: { '2023-03': 40 } }, 2026, '2026-06-01');
    assert.equal(minus.seniorityMonths, 59);
    assert.equal(minus.seniorityBonusDays, 0);
  });
});

describe('Tỷ lệ theo tháng làm việc (Điều 66 NĐ 145/2020)', () => {
  it('vào làm giữa năm: tháng làm ≥ 50% ngày công được tính', () => {
    // 06/2026 co 22 ngay cong; vao lam 10/06 -> 15 ngay (>= 50%) -> tinh 7 thang
    const r = computeEntitlement(policy(), { hire_date: '2026-06-10' }, 2026, '2026-12-31');
    assert.equal(r.countedMonths, 7);
    assert.equal(r.annualEntitlement, 7);
    // Vao lam 20/06 -> 7 ngay cong (< 50%) -> chi tinh 6 thang
    const late = computeEntitlement(policy(), { hire_date: '2026-06-20' }, 2026, '2026-12-31');
    assert.equal(late.countedMonths, 6);
    assert.equal(late.annualEntitlement, 6);
  });

  it('quy tắc số ngày tối thiểu và chỉ tính tháng trọn vẹn', () => {
    const minDays = computeEntitlement(policy({ month_count_rule: 'min_days', month_min_days: 16 }), { hire_date: '2026-06-10' }, 2026, '2026-12-31');
    assert.equal(minDays.countedMonths, 6);
    const full = computeEntitlement(policy({ month_count_rule: 'full_month' }), { hire_date: '2026-06-02' }, 2026, '2026-12-31');
    assert.equal(full.countedMonths, 6);
  });

  it('nghỉ việc giữa năm và tắt tỷ lệ', () => {
    const left = computeEntitlement(policy(), { hire_date: '2024-01-01', end_date: '2026-04-30' }, 2026, '2026-04-30');
    assert.equal(left.countedMonths, 4);
    assert.equal(left.annualEntitlement, 4);
    assert.ok(left.lines.some((l) => l.legal?.includes('Khoản 3 Điều 113')));
    const noProrate = computeEntitlement(policy({ proration_enabled: false }), { hire_date: '2026-06-20' }, 2026, '2026-12-31');
    assert.equal(noProrate.annualEntitlement, 12);
  });

  it('nghỉ không lương vượt hạn mức làm mất tháng', () => {
    const r = computeEntitlement(policy({ rounding: 'none' }), { hire_date: '2020-01-01', unpaid_leave: { '2026-03': 40 } }, 2026, '2026-12-31');
    assert.equal(r.months[2].counted, false);
    assert.equal(r.months[2].excludedByUnpaid, true);
    assert.equal(r.countedMonths, 11);
    const off = computeEntitlement(policy({ unpaid_reduces_service: false }), { hire_date: '2020-01-01', unpaid_leave: { '2026-03': 40 } }, 2026, '2026-12-31');
    assert.equal(off.countedMonths, 12);
  });
});

describe('Cộng dồn theo tháng', () => {
  const monthly = policy({ accrual_method: 'monthly', seniority_enabled: false, rounding: 'none' });

  it('ghi nhận khi hết tháng: đến 15/03 có 2 tháng', () => {
    const r = computeEntitlement(monthly, { hire_date: '2020-01-01' }, 2026, '2026-03-15');
    assert.equal(r.accruedToDate, 2);
    assert.equal(r.annualEntitlement, 12);
  });

  it('ghi nhận đầu tháng: đến 15/03 có 3 tháng', () => {
    const r = computeEntitlement({ ...monthly, accrual_timing: 'month_start' }, { hire_date: '2020-01-01' }, 2026, '2026-03-15');
    assert.equal(r.accruedToDate, 3);
  });

  it('dự phóng 12 tháng tăng dần và kết thúc bằng phép cả năm', () => {
    const months = projectMonthly({ ...monthly, base_days: 14, rounding: 'half' }, { hire_date: '2020-01-01' }, 2026);
    assert.equal(months.length, 12);
    for (let i = 1; i < 12; i++) assert.ok(months[i].accrued >= months[i - 1].accrued);
    assert.equal(months[11].accrued, 14);
    assert.equal(months[0].accrued, 1); // 14/12 = 1,17 -> 1
  });

  it('cấp đầu năm: toàn bộ có ngay từ 01/01', () => {
    const r = computeEntitlement(policy({ seniority_enabled: false }), { hire_date: '2020-01-01' }, 2026, '2026-01-01');
    assert.equal(r.accruedToDate, 12);
  });
});

describe('Chuyển phép và hết hạn', () => {
  const p = policy({ carry_over_max_days: 5, carry_over_expiry_month: 3, carry_over_expiry_day: 31 });

  it('giới hạn số ngày chuyển sang', () => {
    assert.deepEqual(computeRollover(p, 7.5, 2027), { remaining: 7.5, carry: 5, forfeited: 2.5, expiresOn: '2027-03-31' });
    assert.deepEqual(computeRollover(p, 3, 2027), { remaining: 3, carry: 3, forfeited: 0, expiresOn: '2027-03-31' });
    assert.equal(computeRollover(p, -2, 2027).carry, 0);
    assert.equal(computeRollover({ ...p, carry_over_enabled: false }, 4, 2027).forfeited, 4);
  });

  it('hết hạn: phần chưa dùng trước hạn bị hủy (FIFO)', () => {
    assert.equal(computeCarryExpiry(5, 2), 3);
    assert.equal(computeCarryExpiry(5, 8), 0);
    const ledger = { carried_over_days: 5, used_days: 4, used_before_expiry: 2, carry_over_expires_on: '2027-03-31' };
    const before = computeEntitlement(p, { hire_date: '2020-01-01' }, 2027, '2027-02-01', ledger);
    assert.equal(before.carryOver.usable, 5);
    assert.equal(before.carryOver.expiringDays, 3);
    const after = computeEntitlement(p, { hire_date: '2020-01-01' }, 2027, '2027-04-15', ledger);
    assert.equal(after.carryOver.usable, 2);
    assert.equal(after.carryOver.pendingExpiry, true);
    assert.equal(after.balance, 13 + 2 - 4);
    // Da xu ly: so lieu da duoc giam san, khong tru lan nua
    const processed = computeEntitlement(p, { hire_date: '2020-01-01' }, 2027, '2027-04-15', { ...ledger, carried_over_days: 2, carry_over_expired_days: 3, carry_over_processed: true });
    assert.equal(processed.carryOver.usable, 2);
    assert.equal(processed.carryOver.pendingExpiry, false);
  });

  it('số dư âm được cảnh báo, không tự trừ ngày đã dùng', () => {
    const r = computeEntitlement(policy(), { hire_date: '2024-01-01', end_date: '2026-04-30' }, 2026, '2026-04-30', { used_days: 6 });
    assert.equal(r.balance, -2);
    assert.equal(r.isNegative, true);
    assert.equal(r.usedDays, 6);
    assert.ok(r.lines.some((l) => l.tone === 'warning' && l.text.includes('số dư âm')));
  });
});

describe('Làm tròn', () => {
  it('các chế độ làm tròn', () => {
    assert.equal(roundDays(12.58, 'whole'), 13);
    assert.equal(roundDays(12.5, 'whole'), 13);
    assert.equal(roundDays(12.49, 'whole'), 12);
    assert.equal(roundDays(12.58, 'half'), 12.5);
    assert.equal(roundDays(12.75, 'half'), 13);
    assert.equal(roundDays(12.24, 'half'), 12);
    assert.equal(roundDays(12.58, 'none'), 12.6);
    assert.equal(roundDays(7 * (13 / 12), 'whole'), 8); // 7,58
  });
});

describe('Thử việc', () => {
  const hire = { hire_date: '2026-03-01', probation_end: '2026-04-30' };

  it('tích lũy trong thử việc nhưng chỉ dùng sau thử việc', () => {
    const r = computeEntitlement(policy(), hire, 2026, '2026-04-15');
    assert.equal(r.accruedToDate, 10);
    assert.equal(r.probationLockedDays, 10);
    assert.equal(r.usableNow, 0);
    assert.equal(r.probationUsableFrom, '2026-05-01');
    const after = computeEntitlement(policy(), hire, 2026, '2026-05-02');
    assert.equal(after.usableNow, 10);
  });

  it('cho phép dùng trong thử việc / không tính thời gian thử việc', () => {
    assert.equal(computeEntitlement(policy({ probation_usable: true }), hire, 2026, '2026-04-15').usableNow, 10);
    const noAccrue = computeEntitlement(policy({ probation_accrues: false }), hire, 2026, '2026-12-31');
    assert.equal(noAccrue.countedMonths, 8);
  });
});
