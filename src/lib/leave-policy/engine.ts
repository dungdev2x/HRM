/**
 * Bo may tinh phep nam theo chinh sach (ham thuan, khong truy cap CSDL).
 *
 * Cong thuc (khoan 1 Dieu 66 ND 145/2020):
 *   Phep nam = SUM tren cac thang duoc tinh [ (ngay co ban + ngay tham nien cua thang) / 12 ]
 *   -> lam tron theo chinh sach.
 * Khi lam du 12 thang va tham nien khong doi trong nam, ket qua = co ban + tham nien.
 */
import { LEGAL_REFS } from './defaults';
import { addDays, countWorkdays, fullMonthsThrough, maxDate, minDate, monthEnd, monthStart, pad2, viDate } from './dates';
import type {
  AccrualPolicy,
  BalanceLedger,
  CarryOverInfo,
  EngineOptions,
  EntitlementBreakdown,
  ExplanationLine,
  MonthDetail,
  PolicyEmployee,
  RolloverResult,
  RoundingMode,
} from './types';

const DEFAULT_WEEKDAYS = [1, 2, 3, 4, 5];
const ROUND_STEP: Record<RoundingMode, number> = { none: 0.1, half: 0.5, whole: 1 };
const ROUNDING_PHRASES: Record<RoundingMode, string> = {
  whole: 'phần thập phân từ 0,5 trở lên được làm tròn lên 1 ngày',
  half: 'làm tròn đến 0,5 ngày',
  none: 'giữ 1 chữ số thập phân',
};

/** Lam tron so ngay theo che do (phan le >= nua buoc thi lam tron len) */
export function roundDays(value: number, mode: RoundingMode): number {
  const step = ROUND_STEP[mode];
  const sign = value < 0 ? -1 : 1;
  const r = Math.round((Math.abs(value) + 1e-9) / step) * step;
  return sign * Number(r.toFixed(2)) || 0;
}

/** Hien thi so ngay kieu Viet Nam: 12,58 / 13 */
export function formatDays(value: number): string {
  const r = Math.round(value * 100) / 100;
  return String(r === 0 ? 0 : r).replace('.', ',');
}

function signed(value: number): string {
  return `${value > 0 ? '+' : ''}${formatDays(value)}`;
}

function round4(v: number): number {
  return Math.round(v * 10_000) / 10_000;
}

/** Ngay het han phep chuyen sang trong nam `year` (null neu khong het han) */
export function carryOverExpiryDate(policy: AccrualPolicy, year: number): string | null {
  if (!policy.carry_over_enabled || !policy.carry_over_expiry_month || !policy.carry_over_expiry_day) return null;
  const month = Math.min(12, Math.max(1, policy.carry_over_expiry_month));
  const last = Number(monthEnd(year, month).slice(8));
  return `${year}-${pad2(month)}-${pad2(Math.min(last, Math.max(1, policy.carry_over_expiry_day)))}`;
}

/** Ket chuyen cuoi nam: so du con lai -> chuyen sang (toi da tran) va phan bi huy */
export function computeRollover(policy: AccrualPolicy, remaining: number, toYear: number): RolloverResult {
  const positive = Math.max(0, remaining);
  const carry = policy.carry_over_enabled ? Math.min(positive, Math.max(0, policy.carry_over_max_days)) : 0;
  return {
    remaining,
    carry: round4(carry),
    forfeited: round4(positive - carry),
    expiresOn: carry > 0 ? carryOverExpiryDate(policy, toYear) : null,
  };
}

/**
 * Phan phep chuyen sang bi huy khi het han.
 * Nguyen tac FIFO: ngay nghi phat sinh truoc han duoc tru vao phep chuyen sang truoc.
 */
export function computeCarryExpiry(carried: number, usedBeforeExpiry: number): number {
  return round4(Math.max(0, carried - Math.max(0, usedBeforeExpiry)));
}

/* ------------------------------------------------------------------ */
/* Danh gia tung thang                                                  */
/* ------------------------------------------------------------------ */

interface MonthStatus {
  month: number;
  start: string;
  end: string;
  employed: boolean;
  normalDays: number;
  employedDays: number;
  workedDays: number;
  unpaidExcess: number;
  probationExcluded: boolean;
  counted: boolean;
  excludedByUnpaid: boolean;
  note: string;
}

function passesRule(policy: AccrualPolicy, days: number, normal: number): boolean {
  if (days <= 0) return false;
  switch (policy.month_count_rule) {
    case 'full_month':
      return days >= normal;
    case 'min_days':
      return days >= Math.min(Math.max(1, policy.month_min_days), normal);
    case 'half_workdays':
    default:
      return days * 2 >= normal;
  }
}

function evaluateYear(policy: AccrualPolicy, emp: PolicyEmployee, year: number, weekdays: number[]): MonthStatus[] {
  const hire = emp.hire_date.slice(0, 10);
  const end = emp.end_date ? emp.end_date.slice(0, 10) : null;
  const probEnd = emp.probation_end ? emp.probation_end.slice(0, 10) : null;
  const employedInYear = hire <= `${year}-12-31` && (!end || end >= `${year}-01-01`);
  let graceLeft = Math.max(0, policy.unpaid_grace_days);
  const out: MonthStatus[] = [];

  for (let m = 1; m <= 12; m++) {
    const start = monthStart(year, m);
    const finish = monthEnd(year, m);
    const normalDays = countWorkdays(start, finish, weekdays);
    const from = maxDate(start, hire);
    const to = end ? minDate(finish, end) : finish;
    const base = { month: m, start, end: finish, normalDays, unpaidExcess: 0, probationExcluded: false, excludedByUnpaid: false };

    if (from > to) {
      const note = hire > finish ? 'Chưa vào làm' : 'Đã nghỉ việc';
      out.push({ ...base, employed: false, employedDays: 0, workedDays: 0, counted: !policy.proration_enabled && employedInYear, note: !policy.proration_enabled && employedInYear ? `${note} (không áp dụng tỷ lệ)` : note });
      continue;
    }

    const employedDays = countWorkdays(from, to, weekdays);
    let accrualFrom = from;
    let probationExcluded = false;
    if (!policy.probation_accrues && probEnd && probEnd >= from) {
      accrualFrom = maxDate(from, addDays(probEnd, 1));
      probationExcluded = true;
    }
    const accrualDays = accrualFrom > to ? 0 : countWorkdays(accrualFrom, to, weekdays);

    const unpaid = Math.max(0, emp.unpaid_leave?.[`${year}-${pad2(m)}`] ?? 0);
    let unpaidExcess = 0;
    if (policy.unpaid_reduces_service && unpaid > 0) {
      unpaidExcess = Math.max(0, unpaid - graceLeft);
      graceLeft = Math.max(0, graceLeft - unpaid);
    }
    const workedDays = Math.max(0, round4(accrualDays - unpaidExcess));
    const ruleCounted = passesRule(policy, workedDays, normalDays);
    const excludedByUnpaid = unpaidExcess > 0 && passesRule(policy, accrualDays, normalDays) && !ruleCounted;
    const counted = policy.proration_enabled ? ruleCounted : true;

    let note: string;
    if (!policy.proration_enabled) note = 'Tính trọn (không áp dụng tỷ lệ)';
    else if (workedDays >= normalDays) note = 'Làm việc trọn tháng';
    else if (probationExcluded && accrualDays === 0) note = 'Thử việc — không tính theo chính sách';
    else note = `Làm ${formatDays(workedDays)}/${normalDays} ngày công — ${counted ? 'được tính' : 'không đủ điều kiện'}`;
    if (unpaidExcess > 0) note += `; nghỉ không lương vượt mức ${formatDays(unpaidExcess)} ngày`;

    out.push({ ...base, employed: true, employedDays, workedDays, unpaidExcess, probationExcluded, counted, excludedByUnpaid, note });
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Tham nien                                                           */
/* ------------------------------------------------------------------ */

class SeniorityCalculator {
  private readonly cache = new Map<number, MonthStatus[]>();

  constructor(
    private readonly policy: AccrualPolicy,
    private readonly emp: PolicyEmployee,
    private readonly weekdays: number[],
  ) {}

  private year(y: number): MonthStatus[] {
    let v = this.cache.get(y);
    if (!v) {
      v = evaluateYear(this.policy, this.emp, y, this.weekdays);
      this.cache.set(y, v);
    }
    return v;
  }

  /** So thang bi loai do nghi khong luong vuot muc, tinh cac thang da ket thuc truoc/bang `through` */
  excludedMonthsThrough(through: string): number {
    if (!this.policy.unpaid_reduces_service) return 0;
    const leave = this.emp.unpaid_leave;
    if (!leave || Object.keys(leave).length === 0) return 0;
    const firstYear = Number(this.emp.hire_date.slice(0, 4));
    const lastYear = Number(through.slice(0, 4));
    let n = 0;
    for (let y = firstYear; y <= lastYear; y++) {
      for (const s of this.year(y)) if (s.excludedByUnpaid && s.end <= through) n++;
    }
    return n;
  }

  /** So thang tham nien tinh den het ngay `through` */
  monthsThrough(through: string): number {
    const hire = this.emp.hire_date.slice(0, 10);
    if (through < hire) return 0;
    const end = this.emp.end_date ? minDate(through, this.emp.end_date.slice(0, 10)) : through;
    const months = fullMonthsThrough(hire, end) + (this.emp.service_adjustment_months ?? 0) - this.excludedMonthsThrough(end);
    return Math.max(0, months);
  }

  bonusFor(months: number): number {
    if (!this.policy.seniority_enabled) return 0;
    const step = Math.max(1, Math.floor(this.policy.seniority_step_years));
    return Math.floor(Math.floor(months / 12) / step) * Math.max(0, this.policy.seniority_bonus_days);
  }
}

function serviceText(months: number): string {
  const y = Math.floor(months / 12);
  const m = months % 12;
  return m ? `${y} năm ${m} tháng` : `${y} năm`;
}

/* ------------------------------------------------------------------ */
/* Ham chinh                                                            */
/* ------------------------------------------------------------------ */

/**
 * Tinh chi tiet phep nam cua 1 nhan vien trong nam `year`, tai ngay `asOf`.
 * @param ledger so lieu quy phep hien co (phep chuyen sang, dieu chinh, da dung...) - tuy chon
 */
export function computeEntitlement(
  policy: AccrualPolicy,
  employee: PolicyEmployee,
  year: number,
  asOf: string,
  ledger: BalanceLedger = {},
  options: EngineOptions = {},
): EntitlementBreakdown {
  const weekdays = options.workWeekdays?.length ? options.workWeekdays : DEFAULT_WEEKDAYS;
  const hire = employee.hire_date.slice(0, 10);
  const end = employee.end_date ? employee.end_date.slice(0, 10) : null;
  const probEnd = employee.probation_end ? employee.probation_end.slice(0, 10) : null;
  const yearStart = `${year}-01-01`;
  const yearEnd = `${year}-12-31`;
  const base = Math.max(0, policy.base_days);

  const statuses = evaluateYear(policy, employee, year, weekdays);
  const seniority = new SeniorityCalculator(policy, employee, weekdays);

  // Tham nien tung thang
  const fixedMonths = seniority.monthsThrough(`${year - 1}-12-31`);
  const monthBonus = statuses.map((s) => {
    const months = policy.seniority_basis === 'year_start' ? fixedMonths : seniority.monthsThrough(s.end);
    return { months, bonus: seniority.bonusFor(months) };
  });

  const credits = statuses.map((s, i) => (s.counted ? (base + monthBonus[i].bonus) / 12 : 0));
  const annualRaw = round4(credits.reduce((a, b) => a + b, 0));
  const annualEntitlement = roundDays(annualRaw, policy.rounding);
  const grantDate = maxDate(yearStart, hire);

  const accruedAt = (date: string): number => {
    if (date < yearStart || date < hire) return 0;
    if (policy.accrual_method === 'upfront') return date >= grantDate ? annualEntitlement : 0;
    let raw = 0;
    statuses.forEach((s, i) => {
      if (!s.counted) return;
      const creditDate = policy.accrual_timing === 'month_start' ? maxDate(s.start, hire) : end ? minDate(s.end, end) : s.end;
      if (date >= creditDate) raw += credits[i];
    });
    return Math.min(roundDays(raw, policy.rounding), annualEntitlement);
  };

  // Phep chuyen sang
  const carried = Math.max(0, ledger.carried_over_days ?? 0);
  const used = ledger.used_days ?? 0;
  const processed = ledger.carry_over_processed ?? false;
  const expiresOn = ledger.carry_over_expires_on ?? (carried > 0 ? carryOverExpiryDate(policy, year) : null);
  const usedBefore = ledger.used_before_expiry ?? used;
  const forfeitIfExpired = processed || !expiresOn ? 0 : computeCarryExpiry(carried, Math.min(usedBefore, carried));
  const carryAt = (date: string): number => (!processed && expiresOn && date > expiresOn ? carried - forfeitIfExpired : carried);
  const carryOver: CarryOverInfo = {
    days: carried,
    expiresOn,
    expiredDays: ledger.carry_over_expired_days ?? 0,
    expiringDays: forfeitIfExpired,
    pendingExpiry: !processed && !!expiresOn && asOf > expiresOn && forfeitIfExpired > 0,
    usable: round4(carryAt(asOf)),
  };

  const adjustment = ledger.adjustment_days ?? 0;
  const pending = ledger.pending_days ?? 0;
  const accruedToDate = accruedAt(asOf);
  const balance = round4(accruedToDate + carryOver.usable + adjustment - used);

  const probationLocked = !policy.probation_usable && !!probEnd && asOf <= probEnd && asOf >= hire;
  const beforeLock = round4(balance - pending);
  const probationLockedDays = probationLocked ? Math.max(0, Math.min(accruedToDate, beforeLock)) : 0;
  const usableNow = round4(beforeLock - probationLockedDays);
  const borrowableDays = policy.allow_negative ? Math.max(0, policy.max_negative_days) : 0;

  const months: MonthDetail[] = statuses.map((s, i) => {
    const accrued = accruedAt(s.end);
    const carry = round4(carryAt(s.end));
    return {
      month: s.month,
      label: `T${s.month}`,
      employed: s.employed,
      counted: s.counted,
      note: s.note,
      normalDays: s.normalDays,
      workedDays: s.workedDays,
      unpaidExcessDays: s.unpaidExcess,
      excludedByUnpaid: s.excludedByUnpaid,
      seniorityYears: Math.floor(monthBonus[i].months / 12),
      bonusDays: monthBonus[i].bonus,
      credit: round4(credits[i]),
      accrued,
      carryAvailable: carry,
      totalAvailable: round4(accrued + carry + adjustment),
    };
  });

  const countedMonths = statuses.filter((s) => s.counted).length;
  const employedMonths = statuses.filter((s) => s.employed).length;
  const seniorityRef = policy.seniority_basis === 'year_start' ? `${year - 1}-12-31` : end && end < yearEnd ? end : yearEnd;
  const seniorityMonths = seniority.monthsThrough(seniorityRef);
  const seniorityBonusDays = Math.max(0, ...monthBonus.map((b) => b.bonus));

  const lines = buildLines({
    policy, employee, year, asOf, base, statuses, monthBonus, countedMonths, annualRaw, annualEntitlement,
    accruedToDate, grantDate, carryOver, adjustment, used, pending, usableNow, balance, probationLocked,
    probEnd, borrowableDays, seniorityRef, seniorityMonths, seniority,
  });

  return {
    year,
    asOf,
    baseDays: base,
    countedMonths,
    employedMonths,
    seniorityYears: Math.floor(seniorityMonths / 12),
    seniorityMonths,
    seniorityBonusDays,
    annualRaw,
    annualEntitlement,
    accruedToDate,
    carryOver,
    adjustmentDays: adjustment,
    usedDays: used,
    pendingDays: pending,
    balance,
    probationLockedDays,
    probationUsableFrom: probationLocked && probEnd ? addDays(probEnd, 1) : null,
    borrowableDays,
    usableNow,
    isNegative: balance < 0,
    months,
    lines,
  };
}

/** Du phong 12 thang (diem cuoi moi thang) */
export function projectMonthly(
  policy: AccrualPolicy,
  employee: PolicyEmployee,
  year: number,
  ledger: BalanceLedger = {},
  options: EngineOptions = {},
): MonthDetail[] {
  return computeEntitlement(policy, employee, year, `${year}-12-31`, ledger, options).months;
}

/* ------------------------------------------------------------------ */
/* Dong giai thich                                                     */
/* ------------------------------------------------------------------ */

interface LineContext {
  policy: AccrualPolicy;
  employee: PolicyEmployee;
  year: number;
  asOf: string;
  base: number;
  statuses: MonthStatus[];
  monthBonus: { months: number; bonus: number }[];
  countedMonths: number;
  annualRaw: number;
  annualEntitlement: number;
  accruedToDate: number;
  grantDate: string;
  carryOver: CarryOverInfo;
  adjustment: number;
  used: number;
  pending: number;
  usableNow: number;
  balance: number;
  probationLocked: boolean;
  probEnd: string | null;
  borrowableDays: number;
  seniorityRef: string;
  seniorityMonths: number;
  seniority: SeniorityCalculator;
}

function monthList(months: number[]): string {
  return months.map((m) => `T${m}`).join(', ');
}

function buildLines(c: LineContext): ExplanationLine[] {
  const { policy: p, employee: e, year } = c;
  const lines: ExplanationLine[] = [];
  const add = (text: string, tone: ExplanationLine['tone'] = 'normal', legal?: string) => lines.push({ text, tone, legal });
  const hire = e.hire_date.slice(0, 10);
  const end = e.end_date ? e.end_date.slice(0, 10) : null;

  if (hire > `${year}-12-31`) {
    add(`Nhân viên vào làm ngày ${viDate(hire)}, chưa phát sinh phép năm ${year}.`, 'warning');
    return lines;
  }
  if (end && end < `${year}-01-01`) {
    add(`Nhân viên đã nghỉ việc ngày ${viDate(end)}, không phát sinh phép năm ${year}.`, 'warning');
    return lines;
  }

  // 1. Ngay co ban
  const special = c.base > 12 ? ' (công việc nặng nhọc, độc hại hoặc đối tượng được hưởng chế độ riêng)' : '';
  add(`Số ngày phép cơ bản: ${formatDays(c.base)} ngày/năm${special}.`, 'normal', LEGAL_REFS.base);

  // 2. Tham nien
  if (!p.seniority_enabled) {
    add('Chính sách không áp dụng cộng phép theo thâm niên.');
  } else {
    const rule = `cứ đủ ${p.seniority_step_years} năm +${formatDays(p.seniority_bonus_days)} ngày`;
    const first = c.monthBonus[0].bonus;
    const last = c.monthBonus[11].bonus;
    const extra: string[] = [];
    if (e.service_adjustment_months) extra.push(`đã ${e.service_adjustment_months > 0 ? 'cộng' : 'trừ'} ${Math.abs(e.service_adjustment_months)} tháng điều chỉnh thâm niên`);
    const excluded = c.seniority.excludedMonthsThrough(c.seniorityRef);
    if (excluded > 0) extra.push(`đã trừ ${excluded} tháng nghỉ không lương vượt mức`);
    const extraText = extra.length ? ` (${extra.join('; ')})` : '';
    if (first === last) {
      add(
        `Thâm niên ${serviceText(c.seniorityMonths)} (tính đến ${viDate(c.seniorityRef)})${extraText} → +${formatDays(last)} ngày theo Điều 114 BLLĐ 2019 (${rule}).`,
        last > 0 ? 'positive' : 'normal',
      );
    } else {
      const changeIdx = c.monthBonus.findIndex((b) => b.bonus === last);
      const m = changeIdx + 1;
      add(
        `Đủ ${Math.floor(c.monthBonus[changeIdx].months / 12)} năm thâm niên trong tháng ${m}/${year}${extraText}: tháng 1–${m - 1} hưởng +${formatDays(first)} ngày, từ tháng ${m} hưởng +${formatDays(last)} ngày theo Điều 114 BLLĐ 2019 (${rule}, tính theo tỷ lệ tháng).`,
        'positive',
      );
    }
  }

  // 3. So thang duoc tinh
  if (!p.proration_enabled) {
    add('Chính sách không áp dụng tỷ lệ theo tháng: có làm việc trong năm thì hưởng trọn năm.');
  } else if (c.countedMonths === 12) {
    add(`Làm việc đủ 12/12 tháng trong năm ${year}: hưởng trọn số ngày phép.`);
  } else {
    const parts: string[] = [];
    if (hire >= `${year}-01-01`) parts.push(`vào làm ngày ${viDate(hire)}`);
    if (end && end <= `${year}-12-31`) parts.push(`nghỉ việc ngày ${viDate(end)}`);
    const partial = c.statuses.filter((s) => s.employed && s.workedDays < s.normalDays && !s.excludedByUnpaid && !(s.probationExcluded && s.workedDays === 0));
    const ruleText =
      p.month_count_rule === 'half_workdays'
        ? 'tháng làm việc từ 50% ngày công trở lên được tính là 1 tháng'
        : p.month_count_rule === 'min_days'
          ? `tháng làm việc từ ${p.month_min_days} ngày công trở lên được tính là 1 tháng`
          : 'chỉ tính tháng làm việc trọn vẹn';
    const detail = partial.map((s) => `T${s.month}: ${formatDays(s.workedDays)}/${s.normalDays} ngày công → ${s.counted ? 'được tính' : 'không tính'}`);
    add(
      `Số tháng làm việc được tính: ${c.countedMonths}/12${parts.length ? ` (${parts.join(', ')})` : ''}; ${ruleText}${detail.length ? ` — ${detail.join('; ')}` : ''}.`,
      'normal',
      p.month_count_rule === 'half_workdays' ? `${LEGAL_REFS.prorate}; ${LEGAL_REFS.monthRule}` : LEGAL_REFS.prorate,
    );
  }
  const unpaidMonths = c.statuses.filter((s) => s.excludedByUnpaid).map((s) => s.month);
  if (unpaidMonths.length) {
    add(
      `Không tính ${monthList(unpaidMonths)} do nghỉ không lương vượt ${formatDays(p.unpaid_grace_days)} ngày cộng dồn trong năm (phần trong hạn mức vẫn được coi là thời gian làm việc).`,
      'warning',
      LEGAL_REFS.workTime,
    );
  }
  const probMonths = c.statuses.filter((s) => s.probationExcluded && !s.counted && s.employed).map((s) => s.month);
  if (probMonths.length) add(`Chính sách không tính thời gian thử việc để hưởng phép: không tính ${monthList(probMonths)}.`, 'warning');

  // 4. Cong thuc
  const bonuses = new Set(c.monthBonus.filter((_, i) => c.statuses[i].counted).map((b) => b.bonus));
  if (bonuses.size <= 1) {
    const bonus = bonuses.size ? [...bonuses][0] : 0;
    add(`Công thức: (${formatDays(c.base)} + ${formatDays(bonus)}) / 12 × ${c.countedMonths} tháng = ${formatDays(c.annualRaw)} ngày.`, 'normal', LEGAL_REFS.prorate);
  } else {
    add(`Công thức: Σ (${formatDays(c.base)} + ngày thâm niên của tháng) / 12 trên ${c.countedMonths} tháng được tính = ${formatDays(c.annualRaw)} ngày.`, 'normal', LEGAL_REFS.prorate);
  }

  // 5. Lam tron + ket qua
  if (Math.abs(c.annualRaw - c.annualEntitlement) > 1e-6) {
    add(`Làm tròn ${formatDays(c.annualRaw)} → ${formatDays(c.annualEntitlement)} ngày (${ROUNDING_PHRASES[p.rounding]}).`, 'normal', p.rounding === 'whole' ? LEGAL_REFS.rounding : undefined);
  }
  add(`Phép năm ${year} được hưởng: ${formatDays(c.annualEntitlement)} ngày.`, 'positive');

  // 6. Cach cap
  if (p.accrual_method === 'upfront') {
    add(
      c.asOf >= c.grantDate
        ? `Cấp toàn bộ đầu năm: ${formatDays(c.annualEntitlement)} ngày được ghi nhận từ ${viDate(c.grantDate)}.`
        : `Cấp toàn bộ đầu năm: ${formatDays(c.annualEntitlement)} ngày sẽ được ghi nhận từ ${viDate(c.grantDate)}.`,
    );
  } else {
    const remain = Math.max(0, c.annualEntitlement - c.accruedToDate);
    add(
      `Cộng dồn hằng tháng (${p.accrual_timing === 'month_start' ? 'ghi nhận ngày đầu tháng' : 'ghi nhận khi hết tháng'}): đã tích lũy ${formatDays(c.accruedToDate)} ngày tính đến ${viDate(c.asOf)}${remain > 0 ? `, còn ${formatDays(remain)} ngày sẽ được cộng dần đến cuối năm` : ''}.`,
    );
  }

  // 7. Phep chuyen sang
  const co = c.carryOver;
  if (co.days > 0 || co.expiredDays > 0) {
    if (co.expiredDays > 0) {
      add(`Phép năm ${year - 1} chuyển sang: còn ${formatDays(co.days)} ngày; đã hủy ${formatDays(co.expiredDays)} ngày chưa sử dụng khi hết hạn ${viDate(co.expiresOn)}.`, 'warning');
    } else if (co.pendingExpiry) {
      add(`Phép năm ${year - 1} chuyển sang ${formatDays(co.days)} ngày đã hết hạn ngày ${viDate(co.expiresOn)}: ${formatDays(co.expiringDays)} ngày chưa dùng sẽ bị hủy khi hệ thống xử lý.`, 'warning');
    } else if (co.expiresOn) {
      add(
        `Phép năm ${year - 1} chuyển sang: ${formatDays(co.days)} ngày, sử dụng đến hết ${viDate(co.expiresOn)}${co.expiringDays > 0 ? `; nếu không dùng sẽ mất ${formatDays(co.expiringDays)} ngày` : ''}.`,
        co.expiringDays > 0 ? 'warning' : 'normal',
        LEGAL_REFS.combine,
      );
    } else {
      add(`Phép năm ${year - 1} chuyển sang: ${formatDays(co.days)} ngày (không giới hạn thời hạn sử dụng).`, 'normal', LEGAL_REFS.combine);
    }
  }

  // 8. Dieu chinh, da dung
  if (c.adjustment) add(`Điều chỉnh thủ công của bộ phận nhân sự: ${signed(c.adjustment)} ngày.`);
  if (c.used || c.pending) {
    add(`Đã sử dụng ${formatDays(c.used)} ngày${c.pending ? `; đơn đang chờ duyệt ${formatDays(c.pending)} ngày` : ''}.`);
  }

  // 9. Thu viec
  if (c.probationLocked && c.probEnd) {
    add(
      `Đang thử việc đến ${viDate(c.probEnd)}: thời gian thử việc ${p.probation_accrues ? 'vẫn được tính để hưởng phép' : 'không được tính theo chính sách'}, phép tích lũy được sử dụng từ ${viDate(addDays(c.probEnd, 1))}.`,
      'warning',
      p.probation_accrues ? LEGAL_REFS.workTime : undefined,
    );
  }

  // 10. Nghi viec giua nam
  if (end && end >= `${year}-01-01` && end <= `${year}-12-31`) {
    add(`Nghỉ việc ngày ${viDate(end)}: những ngày phép chưa nghỉ được thanh toán bằng tiền.`, 'normal', LEGAL_REFS.payout);
  }

  // 11. So du am
  if (c.balance < 0) {
    add(`Cảnh báo: số ngày đã sử dụng vượt số được hưởng ${formatDays(-c.balance)} ngày (số dư âm), cần bộ phận nhân sự xem xét. Hệ thống không tự trừ lại ngày đã nghỉ.`, 'warning');
  }

  // 12. Ket qua
  const borrow = c.borrowableDays > 0 ? `; được ứng trước tối đa ${formatDays(c.borrowableDays)} ngày` : '';
  add(`Có thể sử dụng ngay: ${formatDays(Math.max(0, c.usableNow))} ngày${borrow}.`, c.usableNow > 0 ? 'positive' : 'warning');
  return lines;
}
