import { ActionButton } from '@/components/ui/ActionButton';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { DataTable } from '@/components/ui/DataTable';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { formatDateTime } from '@/lib/format';
import { can } from '@/lib/permissions';
import { jobNameMap, listJobOverviews, listJobRuns, schedulerEnabled } from '@/jobs/runner';
import { JOB_RUN_STATUS_LABELS, JOB_SCHEDULE_LABELS, JOB_TRIGGER_LABELS } from '@/types/security';

export const metadata = { title: 'Tác vụ tự động' };

export default async function JobsPage() {
  const user = await requirePageAccess('system');
  const canRun = can(user.role, 'system', 'manage');
  const [jobs, runs, enabled] = await Promise.all([listJobOverviews(), listJobRuns(50), schedulerEnabled()]);
  const names = jobNameMap();

  return (
    <>
      <PageHeader
        title="Tác vụ tự động"
        description="Tác vụ chạy định kỳ như gửi email, nhắc hạn hợp đồng, khởi tạo phép năm"
        actions={
          enabled ? (
            <Badge tone="green">Bộ lập lịch đang bật</Badge>
          ) : (
            <Badge tone="gray">Bộ lập lịch đang tắt (bật bằng cấu hình jobs.enabled)</Badge>
          )
        }
      />
      <div className="space-y-6">
        <Card title={`Danh sách tác vụ (${jobs.length})`} flush>
          <div data-tour="jobs-table">
            <DataTable
              rows={jobs}
              rowKey={(j) => j.key}
              columns={[
                {
                  key: 'name',
                  header: 'Tác vụ',
                  render: (j) => (
                    <div>
                      <p className="font-medium text-slate-800">{j.name}</p>
                      <p className="text-xs text-slate-500">{j.description}</p>
                      <p className="font-mono text-[11px] text-slate-400">{j.key}</p>
                    </div>
                  ),
                },
                { key: 'schedule', header: 'Lịch chạy', render: (j) => JOB_SCHEDULE_LABELS[j.schedule] },
                {
                  key: 'last_run',
                  header: 'Lần chạy gần nhất',
                  render: (j) =>
                    j.last_run ? (
                      <div className="text-xs">
                        <StatusBadge value={j.last_run.status} labels={JOB_RUN_STATUS_LABELS} />
                        <p className="mt-1 text-slate-500">{formatDateTime(j.last_run.started_at)}</p>
                        {j.last_run.message && <p className="max-w-xs truncate text-slate-500" title={j.last_run.message}>{j.last_run.message}</p>}
                      </div>
                    ) : (
                      <span className="text-xs text-slate-400">Chưa chạy</span>
                    ),
                },
                {
                  key: 'actions',
                  header: '',
                  align: 'right',
                  render: (j) =>
                    canRun ? (
                      <span data-tour="jobs-run">
                        <ActionButton endpoint={`/api/system/jobs/${j.key}/run`} confirmTitle="Chạy tác vụ" confirmMessage={`Tác vụ “${j.name}” sẽ chạy ngay, không chờ đến lịch định kỳ.`}>
                          Chạy ngay
                        </ActionButton>
                      </span>
                    ) : null,
                },
              ]}
            />
          </div>
        </Card>
        <Card title="Lịch sử chạy (50 lần gần nhất)" flush>
          <DataTable
            rows={runs}
            rowKey={(r) => r.id}
            emptyText="Chưa có lần chạy nào"
            columns={[
              { key: 'started_at', header: 'Bắt đầu', render: (r) => formatDateTime(r.started_at) },
              { key: 'job_key', header: 'Tác vụ', render: (r) => names[r.job_key] ?? r.job_key },
              { key: 'trigger_type', header: 'Kích hoạt', render: (r) => `${JOB_TRIGGER_LABELS[r.trigger_type]}${r.triggered_by_name ? ` (${r.triggered_by_name})` : ''}` },
              { key: 'status', header: 'Kết quả', render: (r) => <StatusBadge value={r.status} labels={JOB_RUN_STATUS_LABELS} tones={{ running: 'blue', success: 'green', failed: 'red', skipped: 'gray' }} /> },
              { key: 'items_processed', header: 'Số mục', align: 'right' },
              { key: 'message', header: 'Ghi chú', render: (r) => <span className="text-xs text-slate-600">{r.message ?? '—'}</span> },
            ]}
          />
        </Card>
      </div>
    </>
  );
}
