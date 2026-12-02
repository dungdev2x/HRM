import { Card } from '@/components/ui/Card';
import { EntityForm, type FormFieldConfig } from '@/components/ui/EntityForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { todayString } from '@/lib/format';
import { can } from '@/lib/permissions';
import { employeeOptions } from '@/services/lookup.service';
import { LEAVE_SESSION_LABELS, toOptions } from '@/types';
import { TRANSPORT_LABELS } from '@/types/business-trip';

export const metadata = { title: 'Đăng ký công tác' };

export default async function NewBusinessTripPage() {
  const user = await requirePageAccess('business_trips');
  const isManager = can(user.role, 'business_trips', 'manage');
  const employees = isManager ? await employeeOptions() : [];
  const today = todayString();
  const sessions = toOptions(LEAVE_SESSION_LABELS);

  const fields: FormFieldConfig[] = [
    ...(isManager
      ? [{ name: 'employee_id', label: 'Nhân viên', type: 'select' as const, options: employees, helpText: 'Để trống nếu đăng ký cho chính bạn', colSpan: 2 as const }]
      : []),
    { name: 'destination', label: 'Nơi công tác', type: 'text', required: true, placeholder: 'VD: Chi nhánh TP. Hồ Chí Minh' },
    { name: 'transport', label: 'Phương tiện', type: 'select', required: true, options: toOptions(TRANSPORT_LABELS) },
    { name: 'purpose', label: 'Mục đích công tác', type: 'textarea', required: true, rows: 2 },
    { name: 'start_date', label: 'Từ ngày', type: 'date', required: true },
    { name: 'start_session', label: 'Buổi bắt đầu', type: 'select', required: true, options: sessions },
    { name: 'end_date', label: 'Đến ngày', type: 'date', required: true },
    { name: 'end_session', label: 'Buổi kết thúc', type: 'select', required: true, options: sessions },
    { name: 'estimated_cost', label: 'Chi phí dự kiến (VNĐ)', type: 'money', helpText: 'Vé, lưu trú, công tác phí...' },
    { name: 'advance_amount', label: 'Đề nghị tạm ứng (VNĐ)', type: 'money' },
    { name: 'accommodation', label: 'Nơi lưu trú', type: 'text', colSpan: 2 },
    { name: 'note', label: 'Ghi chú', type: 'textarea', rows: 2 },
  ];

  return (
    <>
      <PageHeader title="Đăng ký công tác" breadcrumbs={[{ label: 'Công tác', href: '/business-trips' }, { label: 'Đăng ký' }]} />
      <Card className="max-w-3xl">
        <p className="mb-4 text-sm text-slate-500">
          Số ngày công tác được tính theo ngày làm việc (trừ cuối tuần, ngày lễ). Ngày công tác đã duyệt được tính là ngày đi làm.
        </p>
        <div data-tour="business-trips-form">
          <EntityForm
            sections={[{ fields }]}
            initialValues={{ start_date: today, end_date: today, start_session: 'full', end_session: 'full', transport: 'car', estimated_cost: 0, advance_amount: 0 }}
            endpoint="/api/business-trips"
            method="POST"
            redirectTo="/business-trips/:id"
            cancelHref="/business-trips"
            submitLabel="Gửi đơn công tác"
          />
        </div>
      </Card>
    </>
  );
}
