'use client';

import { useRouter } from 'next/navigation';
import { useMemo } from 'react';
import { ActionMenu } from '@/components/ui/ActionMenu';
import { Badge } from '@/components/ui/Badge';
import { buttonClass } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { compilePayrollComponents } from '@/lib/formula';
import type { SelectOption } from '@/types';
import { FORMULA_COMPONENT_KIND_LABELS, type PayrollFormulaComponent } from '@/types/payroll-formula';
import { DependencyGraph } from './DependencyGraph';
import { FormulaEditor } from './FormulaEditor';
import { FormulaReference } from './FormulaReference';
import { KIND_TONES } from './kind-tones';
import { PreviewPanel } from './PreviewPanel';

export interface FormulaWorkbenchProps {
  versionId: number;
  locked: boolean;
  components: PayrollFormulaComponent[];
  /** ?edit=<id> | new : mo trinh soan thao */
  editParam: string | null;
  periods: SelectOption[];
  employees: SelectOption[];
}

export function FormulaWorkbench({ versionId, locked, components, editParam, periods, employees }: FormulaWorkbenchProps) {
  const router = useRouter();
  const base = `/payroll/formulas?version=${versionId}`;

  // Bien dich ca bo ngay tren trinh duyet (engine thuan) de hien trang thai, thu tu tinh va do thi
  const compiled = useMemo(() => compilePayrollComponents(components), [components]);
  const orderIndex = useMemo(() => new Map(compiled.order.map((c, i) => [c, i + 1])), [compiled]);
  const errorOf = useMemo(() => new Map(compiled.components.filter((c) => c.error).map((c) => [c.code, c.error!])), [compiled]);

  const editing =
    editParam === 'new' ? null : editParam ? (components.find((c) => String(c.id) === editParam) ?? undefined) : undefined;
  const editorOpen = !locked && (editParam === 'new' || editing !== undefined);
  const nextOrder = components.reduce((m, c) => Math.max(m, c.sort_order), 0) + 10;

  return (
    <div className="space-y-6">
      <Card
        title="Thành phần lương"
        flush
        actions={
          !locked && (
            <button type="button" className={buttonClass('primary', 'sm')} onClick={() => router.replace(`${base}&edit=new`, { scroll: false })}>
              + Thêm thành phần
            </button>
          )
        }
      >
        {!compiled.ok && components.some((c) => c.is_active) && (
          <div className="border-b border-red-100 bg-red-50 px-5 py-2.5 text-sm text-red-700">
            {compiled.cycle
              ? `Phát hiện phụ thuộc vòng: ${compiled.cycle.join(' → ')}. `
              : 'Một số thành phần đang bật có lỗi. '}
            Kỳ lương dùng phiên bản này sẽ không tính được cho tới khi sửa xong.
          </div>
        )}
        <div className="overflow-x-auto">
          <table className="table-base">
            <thead>
              <tr>
                <th className="w-14 text-center" title="Thứ tự tính theo sắp xếp tô-pô">
                  Bước
                </th>
                <th>Mã / tên</th>
                <th>Loại</th>
                <th>Công thức</th>
                <th>Thuế / BH</th>
                <th>Trạng thái</th>
                <th className="w-12" />
              </tr>
            </thead>
            <tbody>
              {components.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-sm text-slate-500">
                    Phiên bản chưa có thành phần nào.
                  </td>
                </tr>
              )}
              {components.map((c) => {
                const err = errorOf.get(c.code);
                return (
                  <tr key={c.id} className={c.is_active ? '' : 'opacity-60'}>
                    <td className="text-center text-sm font-semibold text-slate-500">{c.is_active && orderIndex.get(c.code) ? orderIndex.get(c.code) : '—'}</td>
                    <td>
                      <div className="font-mono text-xs font-semibold text-slate-800">{c.code}</div>
                      <div className="text-sm text-slate-600">{c.name}</div>
                    </td>
                    <td>
                      <Badge tone={KIND_TONES[c.kind]}>{FORMULA_COMPONENT_KIND_LABELS[c.kind]}</Badge>
                    </td>
                    <td className="max-w-md">
                      <code className="line-clamp-2 font-mono text-xs break-all whitespace-pre-wrap text-slate-700">{c.formula}</code>
                    </td>
                    <td className="text-xs text-slate-600">
                      {c.kind === 'earning' ? (
                        <>
                          {c.is_taxable ? 'Chịu thuế' : 'Miễn thuế'}
                          {c.is_insurable && <div>Tính đóng BH</div>}
                        </>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td>
                      {!c.is_active ? (
                        <Badge tone="gray">Đang tắt</Badge>
                      ) : err ? (
                        <span title={err.message}>
                          <Badge tone="red">Lỗi</Badge>
                          <div className="mt-1 max-w-48 text-xs text-red-600">{err.message}</div>
                        </span>
                      ) : (
                        <Badge tone="green">Hợp lệ</Badge>
                      )}
                    </td>
                    <td className="text-right">
                      {!locked && (
                        <ActionMenu
                          items={[
                            { kind: 'link', label: 'Sửa công thức', icon: 'edit', href: `${base}&edit=${c.id}` },
                            { kind: 'separator' },
                            {
                              kind: 'delete',
                              label: 'Xóa thành phần',
                              endpoint: `/api/payroll/formulas/components/${c.id}`,
                              confirmTitle: 'Xóa thành phần lương',
                              confirmMessage: `Xóa thành phần "${c.name}" (${c.code}) khỏi phiên bản này?`,
                            },
                          ]}
                        />
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="grid gap-6 xl:grid-cols-5">
        <Card title="Sơ đồ phụ thuộc" className="xl:col-span-3">
          <DependencyGraph components={components} compiled={compiled} />
        </Card>
        <Card title="Tra cứu biến và hàm" className="xl:col-span-2">
          <FormulaReference />
        </Card>
      </div>

      <Card title="Chạy thử">
        <PreviewPanel versionId={versionId} periods={periods} employees={employees} />
      </Card>

      {editorOpen && (
        <FormulaEditor
          versionId={versionId}
          component={editing ?? null}
          allComponents={components}
          defaultSortOrder={nextOrder}
          onClose={() => router.replace(base, { scroll: false })}
        />
      )}
    </div>
  );
}
