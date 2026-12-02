import { ActionMenu } from '@/components/ui/ActionMenu';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import type { FormSection } from '@/components/ui/EntityForm';
import { EmptyState } from '@/components/ui/misc';
import { ModalForm } from '@/components/ui/ModalForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { FormulaWorkbench } from '@/components/payroll-formula/FormulaWorkbench';
import { VersionSelect } from '@/components/payroll-formula/VersionSelect';
import { requirePageAccess } from '@/lib/auth';
import { query } from '@/lib/db';
import { formatDate, todayString } from '@/lib/format';
import { spNumber, type PageSearchParams } from '@/lib/page';
import { employeeOptions } from '@/services/lookup.service';
import { listComponents, listVersions } from '@/services/payroll-formula.service';

export const metadata = { title: 'Công thức lương' };

function versionSections(withCopy: boolean): FormSection[] {
  return [
    {
      fields: [
        { name: 'name', label: 'Tên phiên bản', type: 'text', required: true, placeholder: 'VD: Quy chế lương 2027', colSpan: 2 },
        {
          name: 'effective_from',
          label: 'Áp dụng từ ngày',
          type: 'date',
          required: true,
          helpText: 'Kỳ lương có ngày cuối kỳ từ ngày này trở đi sẽ dùng phiên bản này (khi tính lần đầu).',
        },
        ...(withCopy
          ? [{ name: 'copy_from_id', label: 'Sao chép thành phần từ', type: 'select' as const, helpText: 'Để trống để tạo phiên bản rỗng.' }]
          : []),
        { name: 'note', label: 'Ghi chú', type: 'textarea', rows: 2, colSpan: 2 },
      ],
    },
  ];
}

export default async function PayrollFormulasPage({ searchParams }: { searchParams: PageSearchParams }) {
  await requirePageAccess('payroll', 'manage');
  const sp = await searchParams;
  const versions = await listVersions();
  const today = todayString();
  // Mac dinh: phien ban dang hieu luc hom nay, neu khong co thi phien ban moi nhat
  const current =
    versions.find((v) => v.id === spNumber(sp.version)) ?? versions.find((v) => v.effective_from.slice(0, 10) <= today) ?? versions[0];

  const [components, periods, employees] = await Promise.all([
    current ? listComponents(current.id) : Promise.resolve([]),
    query<{ id: number; name: string; status: string }>('SELECT id, name, status FROM payroll_periods ORDER BY year DESC, month DESC LIMIT 36'),
    employeeOptions(),
  ]);

  const versionOptions = versions.map((v) => ({
    value: String(v.id),
    label: `${v.name} — từ ${formatDate(v.effective_from)}`,
  }));
  const createSections = versionSections(true);
  createSections[0].fields = createSections[0].fields.map((f) => (f.name === 'copy_from_id' ? { ...f, options: versionOptions } : f));
  const locked = Boolean(current && current.locked_period_count > 0);

  return (
    <>
      <PageHeader
        title="Công thức lương"
        description="Định nghĩa các khoản thu nhập, khấu trừ bằng công thức mà không cần sửa mã nguồn. Mỗi kỳ lương gắn cố định một phiên bản công thức."
        actions={
          <>
            <ModalForm
              triggerLabel="Tạo phiên bản mới"
              title="Tạo phiên bản công thức"
              description="Phiên bản mới thường được sao chép từ phiên bản hiện tại rồi chỉnh sửa, giúp giữ nguyên số liệu của các kỳ lương cũ."
              endpoint="/api/payroll/formulas/versions"
              method="POST"
              sections={createSections}
              initialValues={{ copy_from_id: current ? String(current.id) : '', effective_from: today }}
              redirectTo="/payroll/formulas?version=:id"
              submitLabel="Tạo phiên bản"
              size="md"
            />
            {current && (
              <ActionMenu
                variant="button"
                label="Phiên bản"
                items={[
                  !locked && {
                    kind: 'modal',
                    label: 'Sửa thông tin phiên bản',
                    icon: 'edit',
                    form: {
                      title: 'Sửa phiên bản công thức',
                      endpoint: `/api/payroll/formulas/versions/${current.id}`,
                      method: 'PUT',
                      sections: versionSections(false),
                      initialValues: { name: current.name, effective_from: current.effective_from, note: current.note },
                      size: 'md',
                    },
                  },
                  !locked && { kind: 'separator' },
                  !locked && {
                    kind: 'delete',
                    label: 'Xóa phiên bản',
                    endpoint: `/api/payroll/formulas/versions/${current.id}`,
                    redirectTo: '/payroll/formulas',
                    confirmTitle: 'Xóa phiên bản công thức',
                    confirmMessage:
                      current.period_count > 0
                        ? `Phiên bản "${current.name}" đang gắn với ${current.period_count} kỳ lương chưa duyệt. Sau khi xóa, các kỳ đó sẽ tự chọn lại phiên bản phù hợp khi tính lại lương.`
                        : `Xóa phiên bản "${current.name}" cùng toàn bộ thành phần của nó?`,
                  },
                  locked && { kind: 'link', label: 'Phiên bản đã khóa — không thể sửa', href: '#', disabled: true },
                ]}
              />
            )}
          </>
        }
      />

      {!current ? (
        <Card>
          <EmptyState title="Chưa có phiên bản công thức" description="Tạo phiên bản đầu tiên để bắt đầu định nghĩa các thành phần lương." />
        </Card>
      ) : (
        <>
          <Card className="mb-6">
            <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
              <div className="w-full max-w-sm">
                <VersionSelect options={versionOptions} value={String(current.id)} />
              </div>
              <dl className="flex flex-wrap gap-x-8 gap-y-2 text-sm">
                <div>
                  <dt className="text-xs text-slate-500">Áp dụng từ</dt>
                  <dd className="font-medium text-slate-800">{formatDate(current.effective_from)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Thành phần đang bật</dt>
                  <dd className="font-medium text-slate-800">
                    {current.active_count} / {current.component_count}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Kỳ lương đang dùng</dt>
                  <dd className="font-medium text-slate-800">{current.period_count}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Trạng thái</dt>
                  <dd>{locked ? <Badge tone="yellow">Đã khóa</Badge> : <Badge tone="green">Có thể chỉnh sửa</Badge>}</dd>
                </div>
              </dl>
            </div>
            {current.note && <p className="mt-3 text-sm text-slate-500">{current.note}</p>}
            {locked && (
              <p className="mt-3 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800">
                Phiên bản này đã được dùng cho {current.locked_period_count} kỳ lương đã duyệt hoặc đã chi trả nên được khóa để bảo
                đảm số liệu đã phát hành có thể tái lập. Muốn thay đổi, hãy tạo phiên bản mới.
              </p>
            )}
          </Card>

          <FormulaWorkbench
            versionId={current.id}
            locked={locked}
            components={components}
            editParam={sp.edit ?? null}
            periods={periods.map((p) => ({ value: String(p.id), label: p.name }))}
            employees={employees}
          />
        </>
      )}
    </>
  );
}
