/**
 * Du lieu mau: chinh sach phep nam mac dinh theo luat cho loai "Nghi phep nam" (ma AL),
 * ap dung tu nam 2021 (BLLD 2019 va ND 145/2020 co hieu luc).
 */
import type { Connection, RowDataPacket } from 'mysql2/promise';
import { LEGAL_DEFAULT_POLICY } from '../../src/lib/leave-policy/defaults';

export default async function seedLeaveAccrualPolicy(conn: Connection): Promise<void> {
  const [types] = await conn.query<RowDataPacket[]>("SELECT id, max_carry_over_days FROM leave_types WHERE code = 'AL' LIMIT 1");
  const type = types[0];
  if (!type) return;
  const p = LEGAL_DEFAULT_POLICY;
  const row: Record<string, string | number | null> = {
    leave_type_id: Number(type.id),
    effective_year: 2021,
    name: 'Chính sách phép năm theo BLLĐ 2019',
    base_days: p.base_days,
    accrual_method: p.accrual_method,
    accrual_timing: p.accrual_timing,
    seniority_enabled: p.seniority_enabled ? 1 : 0,
    seniority_step_years: p.seniority_step_years,
    seniority_bonus_days: p.seniority_bonus_days,
    seniority_basis: p.seniority_basis,
    proration_enabled: p.proration_enabled ? 1 : 0,
    month_count_rule: p.month_count_rule,
    month_min_days: p.month_min_days,
    probation_accrues: p.probation_accrues ? 1 : 0,
    probation_usable: p.probation_usable ? 1 : 0,
    rounding: p.rounding,
    carry_over_enabled: p.carry_over_enabled ? 1 : 0,
    carry_over_max_days: Number(type.max_carry_over_days) || p.carry_over_max_days,
    carry_over_expiry_month: p.carry_over_expiry_month,
    carry_over_expiry_day: p.carry_over_expiry_day,
    unpaid_reduces_service: p.unpaid_reduces_service ? 1 : 0,
    unpaid_grace_days: p.unpaid_grace_days,
    allow_negative: p.allow_negative ? 1 : 0,
    max_negative_days: p.max_negative_days,
    notes: 'Mặc định theo Điều 113, 114 BLLĐ 2019 và Điều 65, 66 Nghị định 145/2020/NĐ-CP.',
    is_active: 1,
  };
  const cols = Object.keys(row);
  await conn.query(
    `INSERT IGNORE INTO leave_accrual_policies (${cols.map((c) => `\`${c}\``).join(',')}) VALUES (${cols.map(() => '?').join(',')})`,
    cols.map((c) => row[c]),
  );
}
