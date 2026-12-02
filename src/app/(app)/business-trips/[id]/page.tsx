import { ApprovalTimeline } from '@/components/approval/ApprovalTimeline';
import { ActionButton, ApprovalButtons } from '@/components/ui/ActionButton';
import { StatusBadge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { DescriptionList } from '@/components/ui/misc';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { formatCurrency, formatDate, formatDateTime, formatNumber, todayString } from '@/lib/format';
import { findOr404, type PageParams } from '@/lib/page';
import { can } from '@/lib/permissions';
import { canUserDecide, getApprovalTrail } from '@/services/approval-engine.service';
import { getBusinessTripForUser } from '@/services/business-trip.service';
import { LEAVE_SESSION_LABELS } from '@/types';
import { BUSINESS_TRIP_STATUS_LABELS, TRANSPORT_LABELS } from '@/types/business-trip';

export const metadata = { title: 'Chi tiết công tác' };

export default async function BusinessTripDetailPage({ params }: { params: PageParams }) {
  const user = await requirePageAccess('business_trips');
  const { id } = await params;
  const tripId = Number(id);
  const canDecide = await canUserDecide(user, 'business_trip', tripId).catch(() => false);
  const trip = await findOr404(getBusinessTripForUser(tripId, user, canDecide));
  const trail = await getApprovalTrail('business_trip', trip.id);
  const isOwner = trip.employee_id === user.employee_id;
  const isManager = can(user.role, 'business_trips', 'manage');
  const today = todayString();
  const cancellable = trip.status === 'pending' ? isOwner || isManager : trip.status === 'approved' && (isManager || (isOwner && trip.start_date > today));
  const completable = trip.status === 'approved' && trip.end_date <= today && (isOwner || isManager);

  return (
    <>
      <PageHeader
        title={`Công tác: ${trip.destination}`}
        description={`${trip.employee_name} (${trip.employee_code})`}
        breadcrumbs={[{ label: 'Công tác', href: '/business-trips' }, { label: `#${trip.id}` }]}
        actions={
          <>
            <StatusBadge value={trip.status} labels={BUSINESS_TRIP_STATUS_LABELS} />
            {trip.status === 'pending' && canDecide && <ApprovalButtons endpoint={`/api/business-trips/${trip.id}/approve`} />}
            {completable && (
              <ActionButton endpoint={`/api/business-trips/${trip.id}/complete`} variant="success" size="md" confirmTitle="Hoàn thành chuyến công tác" confirmMessage="Chuyến công tác sẽ được đánh dấu là đã hoàn thành.">
                Hoàn thành
              </ActionButton>
            )}
            {cancellable && (
              <ActionButton endpoint={`/api/business-trips/${trip.id}/cancel`} size="md" confirmTitle="Hủy đơn công tác" confirmMessage="Đơn công tác sẽ bị hủy và không được xử lý tiếp.">
                Hủy đơn
              </ActionButton>
            )}
          </>
        }
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Thông tin chuyến công tác" className="lg:col-span-2">
          <DescriptionList
            items={[
              { label: 'Nhân viên', value: `${trip.employee_name} (${trip.employee_code})` },
              { label: 'Phòng ban', value: trip.department_name },
              { label: 'Nơi công tác', value: trip.destination },
              { label: 'Phương tiện', value: TRANSPORT_LABELS[trip.transport] },
              {
                label: 'Thời gian',
                value: `${formatDate(trip.start_date)} (${LEAVE_SESSION_LABELS[trip.start_session]}) → ${formatDate(trip.end_date)} (${LEAVE_SESSION_LABELS[trip.end_session]})`,
              },
              { label: 'Số ngày làm việc', value: `${formatNumber(trip.total_days)} ngày` },
              { label: 'Chi phí dự kiến', value: formatCurrency(trip.estimated_cost) },
              { label: 'Đề nghị tạm ứng', value: formatCurrency(trip.advance_amount) },
              { label: 'Nơi lưu trú', value: trip.accommodation },
              { label: 'Ngày gửi', value: formatDateTime(trip.created_at) },
              { label: 'Mục đích', value: trip.purpose, full: true },
              { label: 'Ghi chú', value: trip.note, full: true },
              ...(trip.reject_reason ? [{ label: 'Lý do từ chối', value: trip.reject_reason, full: true }] : []),
            ]}
          />
        </Card>
        <ApprovalTimeline trail={trail} />
      </div>
    </>
  );
}
