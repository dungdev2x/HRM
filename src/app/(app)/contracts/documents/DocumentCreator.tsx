'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { SelectField } from '@/components/ui/SelectField';
import { apiRequest } from '@/lib/client-api';
import type { ContractWithEmployee, Paginated, SelectOption } from '@/types';
import { DOC_PROSE } from './DocumentPaper';

export interface DocumentCreatorProps {
  templates: SelectOption[];
  employees: SelectOption[];
  initialEmployeeId: string;
  initialContractId: string;
}

/** Chon mau + nhan vien (+ hop dong) -> xem truoc -> tao van ban nhap */
export function DocumentCreator({ templates, employees, initialEmployeeId, initialContractId }: DocumentCreatorProps) {
  const router = useRouter();
  const [templateId, setTemplateId] = useState<string>(templates[0] ? String(templates[0].value) : '');
  const [employeeId, setEmployeeId] = useState(initialEmployeeId);
  const [contractId, setContractId] = useState(initialContractId);
  const [contracts, setContracts] = useState<SelectOption[]>([]);
  const [title, setTitle] = useState('');
  const [preview, setPreview] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Hop dong cua nhan vien da chon
  useEffect(() => {
    if (!employeeId) {
      setContracts([]);
      return;
    }
    let cancelled = false;
    void apiRequest<Paginated<ContractWithEmployee>>(`/api/contracts?employee_id=${employeeId}&pageSize=50`).then((res) => {
      if (cancelled || !res.success) return;
      setContracts(res.data.items.map((c) => ({ value: c.id, label: `${c.contract_no} (${c.start_date}${c.end_date ? ` → ${c.end_date}` : ''})` })));
    });
    return () => {
      cancelled = true;
    };
  }, [employeeId]);

  useEffect(() => {
    if (!templateId) return;
    const t = setTimeout(async () => {
      const res = await apiRequest<{ html: string }>('/api/documents/preview', 'POST', {
        template_id: Number(templateId),
        employee_id: employeeId ? Number(employeeId) : null,
        contract_id: contractId ? Number(contractId) : null,
      });
      setPreview(res.success ? res.data.html : '');
      setError(res.success ? null : res.error);
    }, 250);
    return () => clearTimeout(t);
  }, [templateId, employeeId, contractId]);

  async function onSubmit(e: FormEvent): Promise<void> {
    e.preventDefault();
    setSaving(true);
    const res = await apiRequest<{ id: number }>('/api/documents', 'POST', {
      template_id: Number(templateId),
      employee_id: Number(employeeId),
      contract_id: contractId ? Number(contractId) : null,
      title: title || null,
    });
    setSaving(false);
    if (!res.success) {
      setError(res.error);
      return;
    }
    router.push(`/contracts/documents/${res.data.id}`);
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-6 xl:grid-cols-3" data-tour="document-create">
      <div className="card space-y-4 p-5">
        {error && <div className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
        <div>
          <label className="label">Mẫu văn bản <span className="text-red-500">*</span></label>
          <SelectField value={templateId} onChange={setTemplateId} options={templates} clearable={false} />
        </div>
        <div>
          <label className="label">Nhân viên <span className="text-red-500">*</span></label>
          <SelectField
            value={employeeId}
            onChange={(v) => {
              setEmployeeId(v);
              setContractId('');
            }}
            options={employees}
            clearable={false}
          />
        </div>
        <div>
          <label className="label">Hợp đồng liên quan</label>
          <SelectField value={contractId} onChange={setContractId} options={contracts} placeholder="(không gắn hợp đồng)" />
          <p className="mt-1 text-xs text-slate-500">Chọn để điền các trường contract.* (số HĐ, lương, thời hạn).</p>
        </div>
        <div>
          <label className="label" htmlFor="doc-title">Tiêu đề</label>
          <input id="doc-title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Để trống: tên mẫu - tên nhân viên" />
        </div>
        <button
          type="submit"
          disabled={saving || !templateId || !employeeId}
          className="w-full rounded-md bg-brand-600 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50"
        >
          {saving ? 'Đang tạo...' : 'Tạo văn bản (bản nháp)'}
        </button>
        <p className="text-xs text-slate-500">Sau khi tạo, bạn có thể chỉnh nội dung, tải Word/PDF hoặc gửi nhân viên ký.</p>
      </div>
      <div className="xl:col-span-2">
        <div className="max-h-[80vh] overflow-auto rounded-lg bg-slate-100 p-4">
          {preview ? (
            <div className={`mx-auto max-w-[210mm] bg-white p-10 shadow ${DOC_PROSE}`} dangerouslySetInnerHTML={{ __html: preview }} />
          ) : (
            <p className="py-20 text-center text-sm text-slate-400">Chọn mẫu và nhân viên để xem trước</p>
          )}
        </div>
      </div>
    </form>
  );
}
