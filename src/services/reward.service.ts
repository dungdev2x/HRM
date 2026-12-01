import 'server-only';
import { deleteRow, insertRow, paginate, queryOne, updateRow, WhereBuilder } from '@/lib/db';
import { ConflictError, ForbiddenError, NotFoundError } from '@/lib/errors';
import { inScope, scopeCondition, type AccessScope } from '@/lib/scope';
import type { Paginated } from '@/types';
import type { RewardDisciplineWithEmployee, RewardType } from '@/types/payroll';
import type { RewardDisciplineInput } from '@/validations/payroll';

const SELECT_REWARD = `
  SELECT r.*, e.employee_code, e.full_name AS employee_name, d.name AS department_name, pp.code AS period_code
  FROM rewards_disciplines r
  JOIN employees e ON e.id = r.employee_id
  LEFT JOIN departments d ON d.id = e.department_id
  LEFT JOIN payroll_periods pp ON pp.id = r.payroll_period_id`;

const COUNT_REWARD = `
  SELECT COUNT(*) FROM rewards_disciplines r
  JOIN employees e ON e.id = r.employee_id`;

export interface RewardFilter {
  search?: string;
  record_type?: RewardType;
  from?: string;
  to?: string;
  page: number;
  pageSize: number;
}

export async function listRewards(filter: RewardFilter, scope: AccessScope): Promise<Paginated<RewardDisciplineWithEmployee>> {
  const w = new WhereBuilder();
  w.like(['e.full_name', 'e.employee_code', 'r.title', 'r.decision_no'], filter.search);
  w.add('r.record_type = ?', filter.record_type);
  w.add('r.decision_date >= ?', filter.from);
  w.add('r.decision_date <= ?', filter.to);
  const sc = scopeCondition(scope, 'r.employee_id');
  if (sc.clause) w.raw(sc.clause, ...sc.params);
  return paginate<RewardDisciplineWithEmployee>(
    `${SELECT_REWARD} ${w.sql()} ORDER BY r.decision_date DESC, r.id DESC`,
    `${COUNT_REWARD} ${w.sql()}`,
    w.params,
    filter.page,
    filter.pageSize,
  );
}

export async function getReward(id: number, scope?: AccessScope): Promise<RewardDisciplineWithEmployee> {
  const row = await queryOne<RewardDisciplineWithEmployee>(`${SELECT_REWARD} WHERE r.id = ?`, [id]);
  if (!row) throw new NotFoundError('Quyết định khen thưởng/kỷ luật');
  if (scope && !inScope(scope, row.employee_id)) throw new ForbiddenError();
  return row;
}

export async function createReward(input: RewardDisciplineInput, userId: number): Promise<number> {
  return insertRow('rewards_disciplines', { ...input, created_by: userId });
}

function assertEditable(row: RewardDisciplineWithEmployee): void {
  if (row.payroll_period_id) {
    throw new ConflictError(`Quyết định đã được tính vào kỳ lương ${row.period_code ?? ''}, không thể sửa hoặc xóa`);
  }
}

export async function updateReward(id: number, input: RewardDisciplineInput): Promise<void> {
  assertEditable(await getReward(id));
  await updateRow('rewards_disciplines', id, { ...input });
}

export async function deleteReward(id: number): Promise<void> {
  assertEditable(await getReward(id));
  await deleteRow('rewards_disciplines', id);
}
