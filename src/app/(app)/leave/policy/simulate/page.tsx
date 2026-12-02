import { EntitlementExplanation } from '@/components/leave-policy/EntitlementExplanation';
import { Card } from '@/components/ui/Card';
import { FilterBar } from '@/components/ui/FilterBar';
import { EmptyState } from '@/components/ui/misc';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { LEGAL_DEFAULT_POLICY } from '@/lib/leave-policy/defaults';
import { findOr404, spNumber, type PageSearchParams } from '@/lib/page';
import { explainEmployee } from '@/services/leave-policy.service';
import { ANNUAL_LEAVE_CODE, listLeaveTypes } from '@/services/leave-type.service';
import { employeeOptions, yearOptions } from '@/services/lookup.service';
import { PolicyTabs } from '../PolicyTabs';
import { ServiceAdjustments } from './ServiceAdjustments';

export const metadata = { title: 'Mô phỏng phép năm' };

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export default async function LeavePolicySimulatePage({ searchParams }: { searchParams: PageSearchParams }) {
  await requirePageAccess('leave', 'manage');
  const sp = await searchParams;
  const currentYear = new Date().getFullYear();
  const year = spNumber(sp.year, currentYear) ?? currentYear;
  const [allTypes, employees] = await Promise.all([listLeaveTypes({ is_active: '1' }), employeeOptions({ includeInactive: true })]);
  const types = allTypes.filter((t) => Number(t.days_per_year) > 0);
  const fallback = types.find((t) => t.code === ANNUAL_LEAVE_CODE) ?? types[0];
  const typeId = spNumber(sp.leave_type_id, fallback?.id);
  const employeeId = spNumber(sp.employee_id);
  const asOf = sp.as_of && DATE_RE.test(sp.as_of) ? sp.as_of : undefined;

  const explanation = employeeId && typeId ? await findOr404(explainEmployee(employeeId, typeId, year, asOf)) : null;

  return (
    <>
      <PageHeader
        title="Mô phỏng phép năm"
        description="Chọn nhân viên để xem cách hệ thống tính số ngày phép, từng bước và căn cứ pháp lý"
        breadcrumbs={[{ label: 'Đơn nghỉ phép', href: '/leave' }, { label: 'Chính sách phép năm', href: '/leave/policy' }, { label: 'Mô phỏng' }]}
      />
      <PolicyTabs active="simulate" query={typeId ? `leave_type_id=${typeId}&year=${year}` : ''} />
      <Card flush className="mb-6">
        <FilterBar
          basePath="/leave/policy/simulate"
          values={{ employee_id: sp.employee_id, leave_type_id: typeId ? String(typeId) : '', year: String(year), as_of: asOf ?? '' }}
          fields={[
            { name: 'employee_id', label: 'Nhân viên', type: 'select', options: employees },
            { name: 'leave_type_id', label: 'Loại phép', type: 'select', options: types.map((t) => ({ value: t.id, label: t.name })) },
            { name: 'year', label: 'Năm', type: 'select', options: yearOptions(6) },
            { name: 'as_of', label: 'Tính đến ngày', type: 'date' },
          ]}
        />
      </Card>
      {explanation ? (
        <div className="space-y-6">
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
          <ServiceAdjustments employeeId={explanation.employee.id} items={explanation.serviceAdjustments} />
        </div>
      ) : (
        <Card>
          <EmptyState title="Chọn nhân viên để mô phỏng" description="Kết quả gồm bảng diễn giải từng bước, biểu đồ dự phóng 12 tháng và chi tiết theo tháng." />
        </Card>
      )}
    </>
  );
}
