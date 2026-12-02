import { redirect } from 'next/navigation';
import { EntitlementExplanation } from '@/components/leave-policy/EntitlementExplanation';
import { Card } from '@/components/ui/Card';
import { FilterBar, type FilterField } from '@/components/ui/FilterBar';
import { EmptyState } from '@/components/ui/misc';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { LEGAL_DEFAULT_POLICY } from '@/lib/leave-policy/defaults';
import { formatDays } from '@/lib/leave-policy/engine';
import { findOr404, spNumber, type PageSearchParams } from '@/lib/page';
import { getAccessScope, inScope } from '@/lib/scope';
import { query } from '@/lib/db';
import { explainEmployee } from '@/services/leave-policy.service';
import { ANNUAL_LEAVE_CODE, listLeaveTypes } from '@/services/leave-type.service';
import { yearOptions } from '@/services/lookup.service';
import type { SelectOption } from '@/types';

export const metadata = { title: 'Giải thích số ngày phép' };

/** Nhan vien trong pham vi xem (quan ly: ban than + cap duoi) */
async function scopedEmployeeOptions(ids: number[] | null): Promise<SelectOption[]> {
  const where = ids ? `AND e.id IN (${ids.map(() => '?').join(',') || 'NULL'})` : '';
  const rows = await query<{ id: number; employee_code: string; full_name: string }>(
    `SELECT e.id, e.employee_code, e.full_name FROM employees e WHERE e.deleted_at IS NULL ${where} ORDER BY e.full_name`,
    ids ?? [],
  );
  return rows.map((r) => ({ value: r.id, label: `${r.full_name} (${r.employee_code})` }));
}

export default async function LeaveBalanceExplainPage({ searchParams }: { searchParams: PageSearchParams }) {
  const user = await requirePageAccess('leave');
  const sp = await searchParams;
  const currentYear = new Date().getFullYear();
  const year = spNumber(sp.year, currentYear) ?? currentYear;
  const scope = await getAccessScope(user, 'leave');
  const isSelf = scope.kind === 'self';

  const types = (await listLeaveTypes({ is_active: '1' })).filter((t) => Number(t.days_per_year) > 0);
  const fallback = types.find((t) => t.code === ANNUAL_LEAVE_CODE) ?? types[0];
  const typeId = spNumber(sp.leave_type_id, fallback?.id);
  const requested = spNumber(sp.employee_id);
  const employeeId = isSelf ? user.employee_id : (requested ?? user.employee_id);
  if (requested && !inScope(scope, requested)) redirect('/forbidden');

  const explanation = employeeId && typeId ? await findOr404(explainEmployee(employeeId, typeId, year)) : null;
  const fields: FilterField[] = [];
  if (!isSelf) {
    fields.push({ name: 'employee_id', label: 'Nhân viên', type: 'select', options: await scopedEmployeeOptions(scope.kind === 'team' ? scope.employeeIds : null) });
  }
  fields.push(
    { name: 'leave_type_id', label: 'Loại phép', type: 'select', options: types.map((t) => ({ value: t.id, label: t.name })) },
    { name: 'year', label: 'Năm', type: 'select', options: yearOptions() },
  );

  const title = explanation && isSelf ? `Vì sao tôi có ${formatDays(explanation.breakdown.annualEntitlement)} ngày phép?` : 'Giải thích số ngày phép';

  return (
    <>
      <PageHeader
        title={title}
        description="Số ngày phép được tính theo chính sách của công ty, dựa trên Bộ luật Lao động 2019 và Nghị định 145/2020/NĐ-CP"
        breadcrumbs={[{ label: 'Đơn nghỉ phép', href: '/leave' }, { label: 'Quỹ phép', href: `/leave/balances?year=${year}` }, { label: 'Giải thích' }]}
      />
      <Card flush className="mb-6">
        <FilterBar
          basePath="/leave/balances/explain"
          values={{ employee_id: employeeId ? String(employeeId) : '', leave_type_id: typeId ? String(typeId) : '', year: String(year) }}
          fields={fields}
        />
      </Card>
      {explanation ? (
        <EntitlementExplanation
          breakdown={explanation.breakdown}
          employee={explanation.employee}
          leaveTypeName={explanation.leaveType.name}
          policyName={explanation.policy?.name ?? 'Mặc định theo luật'}
          accrualMethod={explanation.policy?.accrual_method ?? LEGAL_DEFAULT_POLICY.accrual_method}
          usingLegalDefault={explanation.usingLegalDefault}
          storedEntitled={explanation.balance ? Number(explanation.balance.entitled_days) : null}
          balanceFlag={explanation.balance?.balance_flag}
        />
      ) : (
        <Card>
          <EmptyState title="Không có dữ liệu" description="Tài khoản chưa được liên kết hồ sơ nhân viên hoặc chưa có loại phép tính theo năm." />
        </Card>
      )}
    </>
  );
}
