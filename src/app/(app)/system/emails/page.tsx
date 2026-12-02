import Link from 'next/link';
import { ActionButton } from '@/components/ui/ActionButton';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { DataTable } from '@/components/ui/DataTable';
import { FilterBar } from '@/components/ui/FilterBar';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pagination } from '@/components/ui/Pagination';
import { requirePageAccess } from '@/lib/auth';
import { formatDateTime } from '@/lib/format';
import { isSmtpConfigured } from '@/lib/mailer';
import { spNumber, type PageSearchParams } from '@/lib/page';
import { parsePageSize } from '@/lib/page-size';
import { can } from '@/lib/permissions';
import { emailCategories, listEmails } from '@/services/email-outbox.service';
import { toOptions } from '@/types';
import { EMAIL_STATUS_LABELS, emailCategoryLabel, type EmailStatus } from '@/types/security';

export const metadata = { title: 'Email hệ thống' };

const STATUS_TONES: Record<EmailStatus, 'yellow' | 'green' | 'red' | 'gray' | 'orange'> = { pending: 'yellow', sent: 'green', failed: 'red', skipped: 'orange' };

export default async function EmailsPage({ searchParams }: { searchParams: PageSearchParams }) {
  const user = await requirePageAccess('system');
  const sp = await searchParams;
  const [result, categories] = await Promise.all([
    listEmails({ status: sp.status, category: sp.category, search: sp.search }, spNumber(sp.page, 1)!, parsePageSize(sp.per_page)),
    emailCategories(),
  ]);
  const smtp = isSmtpConfigured();

  return (
    <>
      <PageHeader
        title="Email hệ thống"
        description="Hàng đợi và lịch sử email hệ thống gửi tự động"
        actions={
          <>
            {smtp ? <Badge tone="green">SMTP đã cấu hình</Badge> : <Badge tone="orange">Chưa cấu hình SMTP, email chỉ được lưu lại</Badge>}
            {can(user.role, 'system', 'manage') && (
              <span data-tour="emails-send-pending">
                <ActionButton endpoint="/api/system/emails/send-pending" variant="primary" size="md">
                  Gửi các email đang chờ
                </ActionButton>
              </span>
            )}
          </>
        }
      />
      {!smtp && (
        <div className="mb-4 rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Khai báo <code>SMTP_HOST</code>, <code>SMTP_PORT</code>, <code>SMTP_USER</code>, <code>SMTP_PASS</code>, <code>MAIL_FROM</code> và{' '}
          <code>APP_URL</code> trong file <code>.env</code> rồi khởi động lại để gửi email thật. Trong lúc đó bạn vẫn xem được nội dung từng email ở đây.
        </div>
      )}
      <Card flush>
        <FilterBar
          basePath="/system/emails"
          values={sp}
          fields={[
            { name: 'search', label: 'Tìm kiếm', type: 'search', placeholder: 'Người nhận, tiêu đề' },
            { name: 'status', label: 'Trạng thái', type: 'select', options: toOptions(EMAIL_STATUS_LABELS) },
            { name: 'category', label: 'Loại', type: 'select', options: categories.map((c) => ({ value: c, label: emailCategoryLabel(c) })) },
          ]}
        />
        <div data-tour="emails-table">
          <DataTable paginate={false}
            rows={result.items}
            rowKey={(r) => r.id}
            emptyText="Chưa có email nào"
            columns={[
              { key: 'created_at', header: 'Thời gian', render: (r) => formatDateTime(r.created_at) },
              {
                key: 'subject',
                header: 'Tiêu đề',
                render: (r) => (
                  <Link href={`/system/emails/${r.id}`} className="font-medium text-brand-700 hover:underline">
                    {r.subject}
                  </Link>
                ),
              },
              { key: 'to_email', header: 'Người nhận', render: (r) => (r.to_name ? `${r.to_name} <${r.to_email}>` : r.to_email) },
              { key: 'category', header: 'Loại', render: (r) => <Badge tone="blue">{emailCategoryLabel(r.category)}</Badge> },
              { key: 'status', header: 'Trạng thái', render: (r) => <StatusBadge value={r.status} labels={EMAIL_STATUS_LABELS} tones={STATUS_TONES} /> },
              { key: 'sent_at', header: 'Gửi lúc', render: (r) => formatDateTime(r.sent_at) },
            ]}
          />
        </div>
        <Pagination basePath="/system/emails" searchParams={sp} page={result.page} totalPages={result.totalPages} total={result.total} />
      </Card>
    </>
  );
}
