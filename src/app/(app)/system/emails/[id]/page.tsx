import { ActionButton } from '@/components/ui/ActionButton';
import { StatusBadge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { DescriptionList } from '@/components/ui/misc';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { formatDateTime } from '@/lib/format';
import { findOr404, type PageParams } from '@/lib/page';
import { can } from '@/lib/permissions';
import { getEmail } from '@/services/email-outbox.service';
import { EMAIL_STATUS_LABELS, EMAIL_STATUS_TONES_DEFAULT, emailCategoryLabel } from '@/types/security';

export const metadata = { title: 'Chi tiết email' };

export default async function EmailDetailPage({ params }: { params: PageParams }) {
  const user = await requirePageAccess('system');
  const { id } = await params;
  const email = await findOr404(getEmail(Number(id)));
  return (
    <>
      <PageHeader
        title={email.subject}
        breadcrumbs={[{ label: 'Email hệ thống', href: '/system/emails' }, { label: `#${email.id}` }]}
        actions={
          can(user.role, 'system', 'manage') && (
            <ActionButton endpoint={`/api/system/emails/${email.id}/resend`} variant="primary" size="md" confirmTitle="Gửi lại email" confirmMessage="Email sẽ được gửi lại tới người nhận ban đầu.">
              Gửi lại
            </ActionButton>
          )
        }
      />
      <div className="grid gap-6 xl:grid-cols-3">
        <Card title="Thông tin">
          <DescriptionList
            columns={2}
            items={[
              { label: 'Người nhận', value: email.to_name ? `${email.to_name} <${email.to_email}>` : email.to_email, full: true },
              { label: 'Loại', value: emailCategoryLabel(email.category) },
              { label: 'Trạng thái', value: <StatusBadge value={email.status} labels={EMAIL_STATUS_LABELS} tones={EMAIL_STATUS_TONES_DEFAULT} /> },
              { label: 'Tạo lúc', value: formatDateTime(email.created_at) },
              { label: 'Gửi lúc', value: formatDateTime(email.sent_at) },
              { label: 'Số lần thử', value: email.attempts },
              { label: 'Tệp đính kèm', value: email.attachment_name },
              { label: 'Lỗi gần nhất', value: email.last_error, full: true },
            ]}
          />
        </Card>
        <Card title="Nội dung" className="xl:col-span-2" flush>
          {/* Khong chay script trong noi dung email; lien ket trong email mo o tab moi (khong dieu huong ben trong khung xem truoc) */}
          <iframe
            title="Nội dung email"
            sandbox="allow-popups allow-popups-to-escape-sandbox"
            srcDoc={`<base target="_blank">${email.html ?? ''}`}
            className="h-[560px] w-full rounded-b-lg bg-white"
          />
        </Card>
      </div>
    </>
  );
}
