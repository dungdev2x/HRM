import Link from 'next/link';
import { AsOfDateControl } from '@/components/employee-changes/AsOfDateControl';
import { Card } from '@/components/ui/Card';
import { formatDate } from '@/lib/format';
import { SALARY_FIELDS, TRACKED_FIELDS, TRACKED_FIELD_LABELS, type EmployeeAsOf } from '@/types/employee-change';

export interface AsOfSnapshotCardProps {
  data: EmployeeAsOf;
  /** Ngay nguoi dung chon (null = chua chon, dang xem hom nay) */
  selected: string | null;
  scheduledCount: number;
  showSalary: boolean;
}

/**
 * The "Ho so theo thoi gian" tren trang tong quan nhan vien:
 * chon 1 ngay -> bang so sanh gia tri tai ngay do voi hien tai, to sang cac dong khac nhau.
 */
export function AsOfSnapshotCard({ data, selected, scheduledCount, showSalary }: AsOfSnapshotCardProps) {
  const fields = TRACKED_FIELDS.filter((f) => showSalary || !SALARY_FIELDS.includes(f));
  const changed = new Set(data.diff.map((d) => d.field));
  const viewing = selected && selected !== data.today;
  const columnLabel = data.mode === 'future' ? `Dự kiến ${formatDate(data.date)}` : `Tại ${formatDate(data.date)}`;

  return (
    <Card
      title="Hồ sơ theo thời gian"
      actions={<AsOfDateControl key={selected ?? 'today'} value={selected} today={data.today} />}
    >
      {!viewing ? (
        <div className="space-y-2 text-sm text-slate-600">
          <p>Chọn một ngày để xem lại hồ sơ trong quá khứ, hoặc xem trạng thái dự kiến theo các quyết định đã lên lịch.</p>
          {scheduledCount > 0 && (
            <p className="rounded-md bg-amber-50 px-3 py-2 text-amber-800">
              Có {scheduledCount} quyết định đang chờ hiệu lực.{' '}
              <Link href={`/employees/${data.employee_id}/history`} className="font-medium underline">
                Xem quá trình &amp; quyết định
              </Link>
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {!data.employed && (
            <p className="rounded-md bg-slate-100 px-3 py-2 text-sm text-slate-700">
              Tại ngày {formatDate(data.date)} nhân viên chưa vào làm hoặc đã nghỉ việc; số liệu dưới đây chỉ mang tính tham khảo.
            </p>
          )}
          <p className="text-sm text-slate-600">
            {data.diff.length === 0
              ? `Không có khác biệt so với hiện tại (${formatDate(data.today)}).`
              : `${data.diff.length} nội dung khác so với hiện tại (${formatDate(data.today)}), được tô màu bên dưới.`}
          </p>
          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold tracking-wide text-slate-500 uppercase">
                <tr>
                  <th className="px-3 py-2">Nội dung</th>
                  <th className="px-3 py-2">{columnLabel}</th>
                  <th className="px-3 py-2">Hiện tại</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {fields.map((f) => {
                  const diff = changed.has(f);
                  return (
                    <tr key={f} className={diff ? 'bg-amber-50' : undefined}>
                      <td className="px-3 py-2 text-slate-500">{TRACKED_FIELD_LABELS[f]}</td>
                      <td className={`px-3 py-2 ${diff ? 'font-semibold text-amber-900' : 'text-slate-800'}`}>{data.display[f]}</td>
                      <td className="px-3 py-2 text-slate-800">{data.current_display[f]}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </Card>
  );
}
