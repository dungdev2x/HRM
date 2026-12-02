import { ActionMenu } from '@/components/ui/ActionMenu';
import { Card } from '@/components/ui/Card';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { ModalForm } from '@/components/ui/ModalForm';
import { requirePageAccess } from '@/lib/auth';
import { formatDate, todayString } from '@/lib/format';
import { findOr404, type PageParams } from '@/lib/page';
import { can } from '@/lib/permissions';
import { listDocuments } from '@/services/employee-profile.service';
import { getEmployeeForUser } from '@/services/employee.service';
import { DOCUMENT_TYPE_LABELS, toOptions, type EmployeeDocument } from '@/types';
import { EmployeeHeader } from '../EmployeeHeader';

export default async function EmployeeDocumentsPage({ params }: { params: PageParams }) {
  const user = await requirePageAccess('employees');
  const { id } = await params;
  const e = await findOr404(getEmployeeForUser(Number(id), user));
  const canManage = can(user.role, 'employees', 'manage');
  const rows = await listDocuments(e.id);
  const today = todayString();

  const columns: Column<EmployeeDocument>[] = [
    {
      key: 'title',
      header: 'Tài liệu',
      render: (r) => (
        <a href={r.file_url} target="_blank" rel="noreferrer" className="font-medium text-brand-700 hover:underline">
          {r.title}
        </a>
      ),
    },
    { key: 'document_type', header: 'Loại', render: (r) => DOCUMENT_TYPE_LABELS[r.document_type] },
    { key: 'issued_date', header: 'Ngày cấp', render: (r) => formatDate(r.issued_date) },
    {
      key: 'expiry_date',
      header: 'Hết hạn',
      render: (r) =>
        r.expiry_date ? <span className={r.expiry_date < today ? 'font-medium text-red-600' : ''}>{formatDate(r.expiry_date)}</span> : '—',
    },
    { key: 'note', header: 'Ghi chú' },
  ];
  if (canManage) {
    columns.push({
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => (
        <ActionMenu
          items={[
            { kind: 'link', label: 'Mở tài liệu', icon: 'view', href: r.file_url, external: true },
            { kind: 'separator' },
            {
              kind: 'delete',
              endpoint: `/api/employees/${e.id}/documents/${r.id}`,
              confirmTitle: 'Xóa tài liệu',
              confirmMessage: `Tài liệu “${r.title}” sẽ bị xóa khỏi hồ sơ nhân viên. Thao tác này không thể hoàn tác.`,
            },
          ]}
        />
      ),
    });
  }

  return (
    <>
      <EmployeeHeader employee={e} active="documents" canManage={canManage} />
      <div className="space-y-6">
        <Card title="Tài liệu hồ sơ" flush
          actions={
            canManage && (
              <ModalForm
                triggerLabel="+ Thêm tài liệu"
                triggerSize="sm"
                title="Thêm tài liệu hồ sơ"
                endpoint={`/api/employees/${e.id}/documents`}
                method="POST"
                submitLabel="Thêm tài liệu"
                initialValues={{ document_type: 'other' }}
                sections={[
                  {
                    fields: [
                      { name: 'title', label: 'Tên tài liệu', type: 'text', required: true },
                      { name: 'document_type', label: 'Loại', type: 'select', required: true, options: toOptions(DOCUMENT_TYPE_LABELS) },
                      { name: 'file_url', label: 'File', type: 'file', required: true },
                      { name: 'issued_date', label: 'Ngày cấp', type: 'date' },
                      { name: 'expiry_date', label: 'Ngày hết hạn', type: 'date' },
                      { name: 'note', label: 'Ghi chú', type: 'text' },
                    ],
                  },
                ]}
              />
            )
          }
        >
          <DataTable columns={columns} rows={rows} rowKey={(r) => r.id} />
        </Card>
      </div>
    </>
  );
}
