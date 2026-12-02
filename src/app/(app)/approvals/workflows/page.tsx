import Link from 'next/link';
import { ActionMenu } from '@/components/ui/ActionMenu';
import { Badge } from '@/components/ui/Badge';
import { LinkButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { formatCurrency, formatNumber } from '@/lib/format';
import { listWorkflows } from '@/services/approval-workflow.service';
import { APPROVAL_REQUEST_TYPE_LABELS, APPROVAL_REQUEST_TYPES, APPROVER_TYPE_LABELS, type ApprovalWorkflowStepWithNames } from '@/types/approval';

export const metadata = { title: 'Luồng phê duyệt' };

function approverText(s: ApprovalWorkflowStepWithNames): string {
  if (s.approver_type === 'role') return `${APPROVER_TYPE_LABELS.role}: ${s.role_name ?? s.role_code ?? '?'}`;
  if (s.approver_type === 'specific_user') return s.user_name ?? 'Người dùng đã xóa';
  return APPROVER_TYPE_LABELS[s.approver_type];
}

export default async function WorkflowsPage() {
  await requirePageAccess('approvals', 'manage');
  const workflows = await listWorkflows();

  return (
    <>
      <PageHeader
        title="Luồng phê duyệt"
        description="Cấu hình các bước duyệt cho từng loại đơn. Thay đổi chỉ áp dụng cho đơn gửi sau đó; đơn đang chờ vẫn theo các bước cũ."
        actions={
          <span data-tour="workflows-create">
            <LinkButton href="/approvals/workflows/new">+ Thêm luồng duyệt</LinkButton>
          </span>
        }
      />
      <div className="grid gap-6 lg:grid-cols-2" data-tour="workflows-list">
        {APPROVAL_REQUEST_TYPES.map((type) => {
          const list = workflows.filter((w) => w.request_type === type);
          return (
            <Card key={type} title={APPROVAL_REQUEST_TYPE_LABELS[type]} flush>
              {list.length === 0 ? (
                <p className="px-5 py-4 text-sm text-slate-400">
                  Chưa có luồng — mặc định quản lý trực tiếp duyệt (không có thì Phòng Nhân sự).
                </p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {list.map((w) => (
                    <li key={w.id} className="px-5 py-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link href={`/approvals/workflows/${w.id}`} className="font-medium text-brand-700 hover:underline">
                          {w.name}
                        </Link>
                        {!w.is_active && <Badge tone="gray">Ngừng dùng</Badge>}
                        {w.condition_min_days !== null && <Badge tone="blue">Từ {formatNumber(w.condition_min_days)} ngày</Badge>}
                        {w.condition_min_amount !== null && <Badge tone="purple">Từ {formatCurrency(w.condition_min_amount)}</Badge>}
                        {w.priority > 0 && <span className="text-xs text-slate-400">ưu tiên {w.priority}</span>}
                        <span className="ml-auto flex gap-1">
                          <ActionMenu
                            items={[
                              { kind: 'link', label: 'Chỉnh sửa', icon: 'edit', href: `/approvals/workflows/${w.id}` },
                              { kind: 'separator' },
                              {
                                kind: 'delete',
                                endpoint: `/api/approval-workflows/${w.id}`,
                                confirmTitle: 'Xóa luồng phê duyệt',
                                confirmMessage: `Luồng “${w.name}” sẽ bị xóa vĩnh viễn. Các đơn gửi sau sẽ áp dụng luồng khác hoặc luồng duyệt mặc định.`,
                              },
                            ]}
                          />
                        </span>
                      </div>
                      <ol className="mt-2 flex flex-wrap items-center gap-1 text-xs text-slate-600">
                        {w.steps.map((s, i) => (
                          <li key={s.id} className="flex items-center gap-1">
                            {i > 0 && <span className="text-slate-300">→</span>}
                            <span className="rounded bg-slate-100 px-1.5 py-0.5" title={approverText(s)}>
                              {s.step_order}. {s.name}
                            </span>
                          </li>
                        ))}
                      </ol>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          );
        })}
      </div>
    </>
  );
}
