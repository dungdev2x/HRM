import { Card } from '@/components/ui/Card';
import { EntityForm } from '@/components/ui/EntityForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { can } from '@/lib/permissions';
import { employeeOptions } from '@/services/lookup.service';
import { adjustmentFormSections } from '../../form-config';

export const metadata = { title: 'Gửi giải trình chấm công' };

export default async function NewAdjustmentPage() {
  const user = await requirePageAccess('attendance');
  const employees = can(user.role, 'attendance', 'manage') ? await employeeOptions() : null;
  return (
    <>
      <PageHeader
        title="Gửi giải trình chấm công"
        breadcrumbs={[{ label: 'Chấm công', href: '/attendance' }, { label: 'Giải trình', href: '/attendance/adjustments' }, { label: 'Gửi mới' }]}
      />
      <Card>
        {!user.employee_id && !employees ? (
          <p className="text-sm text-slate-500">Tài khoản của bạn chưa được liên kết với hồ sơ nhân viên.</p>
        ) : (
          <EntityForm
            sections={adjustmentFormSections({ employees })}
            endpoint="/api/attendance-adjustments"
            method="POST"
            redirectTo="/attendance/adjustments"
            cancelHref="/attendance/adjustments"
            submitLabel="Gửi giải trình"
          />
        )}
      </Card>
    </>
  );
}
