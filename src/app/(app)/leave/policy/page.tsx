import { Card } from '@/components/ui/Card';
import { FilterBar } from '@/components/ui/FilterBar';
import { EmptyState } from '@/components/ui/misc';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { LEGAL_DEFAULT_POLICY } from '@/lib/leave-policy/defaults';
import { spNumber, type PageSearchParams } from '@/lib/page';
import { getEffectivePolicy, listPolicyVersions, toEnginePolicy } from '@/services/leave-policy.service';
import { ANNUAL_LEAVE_CODE, listLeaveTypes } from '@/services/leave-type.service';
import { yearOptions } from '@/services/lookup.service';
import { PolicyForm, type PolicyFormValues } from './PolicyForm';
import { PolicyTabs } from './PolicyTabs';

export const metadata = { title: 'Chính sách phép năm' };

export default async function LeavePolicyPage({ searchParams }: { searchParams: PageSearchParams }) {
  await requirePageAccess('leave', 'manage');
  const sp = await searchParams;
  const currentYear = new Date().getFullYear();
  const year = spNumber(sp.year, currentYear) ?? currentYear;
  const types = (await listLeaveTypes({ is_active: '1' })).filter((t) => Number(t.days_per_year) > 0);
  const fallback = types.find((t) => t.code === ANNUAL_LEAVE_CODE) ?? types[0];
  const typeId = spNumber(sp.leave_type_id, fallback?.id);
  const type = types.find((t) => t.id === typeId) ?? fallback;

  const header = (
    <PageHeader
      title="Chính sách phép năm"
      description="Cấu hình cách tính phép năm theo Bộ luật Lao động 2019 (Điều 113, 114) và Nghị định 145/2020/NĐ-CP (Điều 65, 66)"
      breadcrumbs={[{ label: 'Đơn nghỉ phép', href: '/leave' }, { label: 'Chính sách phép năm' }]}
    />
  );

  if (!type) {
    return (
      <>
        {header}
        <Card>
          <EmptyState title="Chưa có loại phép tính theo quỹ năm" description="Hãy tạo loại nghỉ phép có số ngày/năm lớn hơn 0 (ví dụ: Nghỉ phép năm)." />
        </Card>
      </>
    );
  }

  const [effective, versions] = await Promise.all([getEffectivePolicy(type.id, year), listPolicyVersions(type.id)]);
  const initial: PolicyFormValues = effective
    ? { ...toEnginePolicy(effective), name: effective.name, notes: effective.notes, effective_year: effective.effective_year }
    : {
        ...LEGAL_DEFAULT_POLICY,
        base_days: Number(type.days_per_year) || LEGAL_DEFAULT_POLICY.base_days,
        carry_over_enabled: !!type.allow_carry_over,
        carry_over_max_days: Number(type.max_carry_over_days) || LEGAL_DEFAULT_POLICY.carry_over_max_days,
        name: `Chính sách ${type.name.toLowerCase()} theo BLLĐ 2019`,
        notes: null,
        effective_year: year,
      };
  const query = `leave_type_id=${type.id}&year=${year}`;

  return (
    <>
      {header}
      <PolicyTabs active="config" query={query} />
      <Card flush className="mb-6">
        <FilterBar
          basePath="/leave/policy"
          values={{ leave_type_id: String(type.id), year: String(year) }}
          fields={[
            { name: 'leave_type_id', label: 'Loại phép', type: 'select', options: types.map((t) => ({ value: t.id, label: t.name })) },
            { name: 'year', label: 'Năm áp dụng', type: 'select', options: yearOptions() },
          ]}
        />
      </Card>
      <PolicyForm
        key={`${type.id}-${year}-${effective?.id ?? 'new'}-${effective?.updated_at ?? ''}`}
        leaveTypeId={type.id}
        leaveTypeName={type.name}
        year={year}
        initial={initial}
        hasPolicy={!!effective}
        versions={versions.map((v) => ({ id: v.id, effective_year: v.effective_year, name: v.name, updated_at: v.updated_at, is_active: v.is_active }))}
      />
    </>
  );
}
