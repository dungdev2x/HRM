import { StatusBadge } from '@/components/ui/Badge';
import { GetForm } from '@/components/navigation/GetForm';
import { Card } from '@/components/ui/Card';
import { FilterBar } from '@/components/ui/FilterBar';
import { ModalForm } from '@/components/ui/ModalForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pagination } from '@/components/ui/Pagination';
import { requirePageAccess } from '@/lib/auth';
import { formatDateTime } from '@/lib/format';
import { spNumber, type PageSearchParams } from '@/lib/page';
import { parsePageSize } from '@/lib/page-size';
import { can } from '@/lib/permissions';
import { listFeedback, lookupFeedback } from '@/services/feedback.service';
import { departmentOptions } from '@/services/lookup.service';
import { toOptions } from '@/types/common';
import { FEEDBACK_CATEGORY_LABELS, FEEDBACK_STATUS_LABELS } from '@/types/engagement';
import { FeedbackForm } from './FeedbackForm';

export const metadata = { title: 'Hộp thư góp ý' };

const STATUS_TONES = { new: 'yellow', in_review: 'blue', resolved: 'green' } as const;

export default async function FeedbackPage({ searchParams }: { searchParams: PageSearchParams }) {
  const user = await requirePageAccess('engagement');
  const sp = await searchParams;
  const manage = can(user.role, 'engagement', 'manage');
  const [departments, lookup, list] = await Promise.all([
    departmentOptions(),
    sp.code ? lookupFeedback(sp.code) : Promise.resolve(null),
    manage ? listFeedback({ status: sp.status, category: sp.category, search: sp.search }, spNumber(sp.page, 1)!, parsePageSize(sp.per_page)) : Promise.resolve(null),
  ]);

  return (
    <>
      <PageHeader
        title="Hộp thư góp ý ẩn danh"
        description="Góp ý, phản ánh hoặc đặt câu hỏi mà không cần để lại danh tính"
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6">
          <Card title="Gửi góp ý">
            <FeedbackForm departments={departments.map((d) => ({ value: String(d.value), label: d.label }))} />
          </Card>
          <Card title="Tra cứu phản hồi">
            <GetForm action="/engagement/feedback" className="flex gap-2" data-tour="feedback-lookup">
              <input key={sp.code ?? ''} name="code" defaultValue={sp.code ?? ''} placeholder="Mã tra cứu, VD: ABCD-EFGH-JKLM" className="input font-mono uppercase" />
              <button type="submit" className="shrink-0 rounded-md bg-brand-600 px-4 text-sm font-medium text-white hover:bg-brand-700">
                Tra cứu
              </button>
            </GetForm>
            {sp.code &&
              (lookup ? (
                <div className="mt-4 space-y-2 text-sm">
                  <p className="flex items-center gap-2">
                    <StatusBadge value={lookup.status} labels={FEEDBACK_STATUS_LABELS} tones={STATUS_TONES} />
                    <span className="text-xs text-slate-400">Gửi lúc {formatDateTime(lookup.created_at)}</span>
                  </p>
                  <p className="rounded bg-slate-50 px-3 py-2 whitespace-pre-line text-slate-700">{lookup.content}</p>
                  {lookup.hr_reply ? (
                    <div className="rounded border border-emerald-200 bg-emerald-50 px-3 py-2">
                      <p className="text-xs font-medium text-emerald-800">Phản hồi ({formatDateTime(lookup.replied_at)})</p>
                      <p className="mt-1 whitespace-pre-line text-slate-800">{lookup.hr_reply}</p>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500">Chưa có phản hồi, vui lòng quay lại sau.</p>
                  )}
                </div>
              ) : (
                <p className="mt-3 text-sm text-red-600">Không tìm thấy góp ý với mã này.</p>
              ))}
          </Card>
        </div>

        <div className="lg:col-span-2">
          {list ? (
            <Card flush title={`Góp ý đã nhận (${list.total})`}>
              <FilterBar
                basePath="/engagement/feedback"
                values={sp}
                fields={[
                  { name: 'search', label: 'Tìm kiếm', type: 'search', placeholder: 'Nội dung' },
                  { name: 'status', label: 'Trạng thái', type: 'select', options: toOptions(FEEDBACK_STATUS_LABELS) },
                  { name: 'category', label: 'Loại', type: 'select', options: toOptions(FEEDBACK_CATEGORY_LABELS) },
                ]}
              />
              {list.items.length === 0 ? (
                <p className="p-10 text-center text-sm text-slate-400">Chưa có góp ý nào</p>
              ) : (
                <ul className="divide-y divide-slate-100" data-tour="feedback-list">
                  {list.items.map((f) => (
                    <li key={f.id} className="space-y-2 px-5 py-4">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <StatusBadge value={f.status} labels={FEEDBACK_STATUS_LABELS} tones={STATUS_TONES} />
                        <span className="font-medium text-slate-600">{FEEDBACK_CATEGORY_LABELS[f.category]}</span>
                        {f.department_name && <span className="text-slate-400">· {f.department_name}</span>}
                        <span className="ml-auto text-slate-400">{formatDateTime(f.created_at)}</span>
                      </div>
                      <p className="text-sm whitespace-pre-line text-slate-800">{f.content}</p>
                      {f.hr_reply && (
                        <p className="rounded border-l-2 border-emerald-400 bg-emerald-50/60 px-3 py-1.5 text-sm whitespace-pre-line text-slate-700">
                          {f.hr_reply}
                        </p>
                      )}
                      <ModalForm
                        triggerLabel={f.hr_reply ? 'Sửa phản hồi' : 'Phản hồi'}
                        triggerVariant="secondary"
                        triggerSize="sm"
                        title="Phản hồi góp ý"
                        description="Người gửi dùng mã tra cứu để xem phản hồi."
                        size="md"
                        endpoint={`/api/feedback/${f.id}`}
                        method="PUT"
                        initialValues={{ status: f.status === 'new' ? 'resolved' : f.status, hr_reply: f.hr_reply }}
                        sections={[
                          {
                            fields: [
                              { name: 'status', label: 'Trạng thái', type: 'select', required: true, options: toOptions(FEEDBACK_STATUS_LABELS), colSpan: 2 },
                              { name: 'hr_reply', label: 'Nội dung phản hồi', type: 'textarea', rows: 5 },
                            ],
                          },
                        ]}
                      />
                    </li>
                  ))}
                </ul>
              )}
              <Pagination basePath="/engagement/feedback" searchParams={sp} page={list.page} totalPages={list.totalPages} total={list.total} />
            </Card>
          ) : (
            <Card title="Cách gửi góp ý ẩn danh">
              <ol className="list-decimal space-y-2 pl-5 text-sm text-slate-700">
                <li>Bạn viết góp ý và gửi. Hệ thống <strong>không lưu</strong> tên, tài khoản, phòng ban của bạn hay địa chỉ IP.</li>
                <li>Bạn nhận một <strong>mã tra cứu</strong>. Mã chỉ hiện một lần, vui lòng lưu lại.</li>
                <li>Phòng Nhân sự đọc góp ý và trả lời. Dùng mã tra cứu ở khung bên trái để xem phản hồi.</li>
              </ol>
              <p className="mt-4 text-xs text-slate-500">
                Lưu ý: nội dung bạn viết có thể làm lộ danh tính nếu chứa chi tiết chỉ bạn biết. Mục “Phòng ban liên quan” là phòng ban được nhắc tới trong góp ý và không bắt buộc.
              </p>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
