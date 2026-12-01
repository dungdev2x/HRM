import { Card } from '@/components/ui/Card';
import { EntityForm } from '@/components/ui/EntityForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { todayString } from '@/lib/format';
import { can } from '@/lib/permissions';
import { employeeOptions } from '@/services/lookup.service';
import { MAX_OVERTIME_HOURS_PER_DAY } from '@/services/overtime.service';
import { overtimeFormSections } from '../../leave/form-config';

export const metadata = { title: 'Đăng ký làm thêm giờ' };

export default async function NewOvertimePage() {
  const user = await requirePageAccess('overtime');
  const isManager = can(user.role, 'overtime', 'manage');
  const employees = isManager ? await employeeOptions() : null;
  return (
    <>
      <PageHeader title="Đăng ký làm thêm giờ" breadcrumbs={[{ label: 'Làm thêm giờ', href: '/overtime' }, { label: 'Đăng ký' }]} />
      <Card>
        {!user.employee_id && !isManager ? (
          <p className="text-sm text-slate-500">Tài khoản của bạn chưa được liên kết với hồ sơ nhân viên.</p>
        ) : (
          <>
            <p className="mb-4 text-sm text-slate-500">
              Hệ số mặc định theo Bộ luật Lao động 2019: ngày thường 150%, ngày nghỉ hằng tuần 200%, ngày lễ/Tết 300%. Tối đa{' '}
              {MAX_OVERTIME_HOURS_PER_DAY} giờ/ngày.
            </p>
            <EntityForm
              sections={overtimeFormSections({ employees })}
              initialValues={{ work_date: todayString(), start_time: '18:00', end_time: '20:00', overtime_type: 'weekday' }}
              endpoint="/api/overtime-requests"
              method="POST"
              redirectTo="/overtime"
              cancelHref="/overtime"
              submitLabel="Gửi đăng ký"
            />
          </>
        )}
      </Card>
    </>
  );
}
