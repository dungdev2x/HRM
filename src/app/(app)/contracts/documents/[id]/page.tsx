import { ActionButton } from '@/components/ui/ActionButton';
import { ActionMenu } from '@/components/ui/ActionMenu';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { buttonClass } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DescriptionList } from '@/components/ui/misc';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { formatDateTime } from '@/lib/format';
import { findOr404, type PageParams } from '@/lib/page';
import { canManageDocuments, getDocument, verifyDocument } from '@/services/document.service';
import { DOCUMENT_TEMPLATE_TYPE_LABELS, GENERATED_DOCUMENT_STATUS_LABELS } from '@/types/document';
import { PrintButton } from '../../[id]/PrintButton';
import { DocumentPaper } from '../DocumentPaper';
import { SignaturePad } from './SignaturePad';

export const metadata = { title: 'Văn bản' };

export default async function DocumentDetailPage({ params }: { params: PageParams }) {
  const user = await requirePageAccess();
  const { id } = await params;
  const doc = await findOr404(getDocument(Number(id), user));
  const manage = canManageDocuments(user);
  const isSigner = user.employee_id !== null && user.employee_id === doc.employee_id;
  const intact = verifyDocument(doc);

  return (
    <>
      <div className="print:hidden">
        <PageHeader
          title={doc.title}
          description={`${doc.employee_name} (${doc.employee_code})${doc.contract_no ? ` · HĐ ${doc.contract_no}` : ''}`}
          breadcrumbs={[{ label: manage ? 'Văn bản đã tạo' : 'Văn bản của tôi', href: '/contracts/documents' }, { label: doc.title }]}
          actions={
            <>
              <StatusBadge value={doc.status} labels={GENERATED_DOCUMENT_STATUS_LABELS} tones={{ pending_signature: 'yellow', signed: 'green' }} />
              <PrintButton label="In / Lưu PDF" />
              <a href={`/api/documents/${doc.id}/docx`} download className={buttonClass('secondary', 'md')}>
                ⬇ Word
              </a>
              <a href={`/api/documents/${doc.id}/pdf`} download className={buttonClass('secondary', 'md')}>
                ⬇ PDF
              </a>
              {manage && doc.status === 'draft' && (
                <ActionButton
                  endpoint={`/api/documents/${doc.id}/send`}
                  variant="primary"
                  size="md"
                  confirmTitle="Gửi văn bản để ký"
                  confirmMessage={`Văn bản “${doc.title}” sẽ được gửi tới ${doc.employee_name} để ký điện tử. Sau khi gửi, nội dung văn bản không thể chỉnh sửa.`}
                  confirmLabel="Gửi ký"
                >
                  Gửi ký
                </ActionButton>
              )}
              {manage && (
                <ActionMenu
                  variant="button"
                  label="Thao tác"
                  items={[
                    doc.status === 'draft' && {
                      kind: 'modal',
                      label: 'Chỉnh sửa nội dung',
                      icon: 'edit',
                      form: {
                        title: 'Sửa nội dung văn bản',
                        description: 'Chỉ sửa được khi văn bản còn là bản nháp. Nội dung HTML được lọc an toàn khi lưu.',
                        initialValues: { title: doc.title, rendered_html: doc.rendered_html },
                        endpoint: `/api/documents/${doc.id}`,
                        method: 'PUT',
                        sections: [
                          {
                            fields: [
                              { name: 'title', label: 'Tiêu đề', type: 'text', required: true, colSpan: 2 },
                              { name: 'rendered_html', label: 'Nội dung (HTML)', type: 'textarea', rows: 18, required: true },
                            ],
                          },
                        ],
                      },
                    },
                    (doc.status === 'draft' || doc.status === 'pending_signature') && {
                      kind: 'action',
                      label: 'Hủy văn bản',
                      icon: 'close',
                      endpoint: `/api/documents/${doc.id}/cancel`,
                      confirmTitle: 'Hủy văn bản',
                      confirmMessage: `Văn bản “${doc.title}” sẽ chuyển sang trạng thái đã hủy và nhân viên không thể ký được nữa.`,
                      confirmLabel: 'Hủy văn bản',
                      tone: 'warning',
                    },
                    { kind: 'separator' },
                    (doc.status === 'draft' || doc.status === 'cancelled') && {
                      kind: 'delete',
                      endpoint: `/api/documents/${doc.id}`,
                      redirectTo: '/contracts/documents',
                      confirmTitle: 'Xóa văn bản',
                      confirmMessage: `Văn bản “${doc.title}” sẽ bị xóa vĩnh viễn. Thao tác này không thể hoàn tác.`,
                    },
                  ]}
                />
              )}
            </>
          }
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-4">
        <div className="xl:col-span-3">
          <DocumentPaper html={doc.rendered_html}>
            {doc.status === 'signed' && (
              <div className="mt-10 flex justify-end">
                <div className="w-72 text-center text-[15px] [font-family:'Times_New_Roman',Times,serif]">
                  <p className="font-bold">NGƯỜI LAO ĐỘNG</p>
                  {doc.signature_image && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={doc.signature_image} alt={`Chữ ký của ${doc.signer_name ?? doc.employee_name}`} className="mx-auto h-24 object-contain" />
                  )}
                  <p className="font-bold">{doc.signer_name}</p>
                  <p className="text-xs text-slate-500 italic">Ký điện tử nội bộ lúc {formatDateTime(doc.signed_at)}</p>
                </div>
              </div>
            )}
          </DocumentPaper>
        </div>

        <div className="space-y-6 print:hidden">
          {doc.status === 'pending_signature' && isSigner && (
            <Card title="Ký văn bản">
              <SignaturePad documentId={doc.id} expectedName={doc.employee_name} />
            </Card>
          )}
          {doc.status === 'pending_signature' && !isSigner && (
            <Card>
              <p className="text-sm text-slate-600">Đang chờ {doc.employee_name} ký trên hệ thống (đã gửi lúc {formatDateTime(doc.sent_at)}).</p>
            </Card>
          )}
          <Card title="Thông tin">
            <DescriptionList
              columns={2}
              items={[
                { label: 'Mẫu', value: doc.template_name },
                { label: 'Loại', value: doc.doc_type ? DOCUMENT_TEMPLATE_TYPE_LABELS[doc.doc_type] : null },
                { label: 'Người tạo', value: doc.creator_name },
                { label: 'Tạo lúc', value: formatDateTime(doc.created_at) },
                { label: 'Gửi ký lúc', value: formatDateTime(doc.sent_at) },
                { label: 'Ký lúc', value: formatDateTime(doc.signed_at) },
              ]}
            />
          </Card>
          {doc.status === 'signed' && (
            <Card title="Xác thực chữ ký" >
              <div className="space-y-2 text-sm" data-tour="document-verify">
                {intact ? <Badge tone="green">Nội dung nguyên vẹn kể từ khi ký</Badge> : <Badge tone="red">Nội dung đã thay đổi sau khi ký!</Badge>}
                <p className="text-xs text-slate-500">Mã băm SHA-256 lúc ký:</p>
                <code className="block rounded bg-slate-100 p-2 text-[10px] break-all">{doc.document_hash}</code>
                {manage && <p className="text-xs text-slate-500">IP người ký: {doc.signer_ip ?? '—'}</p>}
                <p className="text-xs text-slate-500">
                  Chữ ký điện tử nội bộ (ảnh chữ ký + thời điểm + IP + mã băm), không phải chữ ký số có chứng thư của tổ chức cung cấp dịch vụ chứng thực.
                </p>
              </div>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
