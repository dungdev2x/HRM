'use client';

import { Dialog, DialogBackdrop, DialogPanel, DialogTitle } from '@headlessui/react';
import { useRouter } from 'next/navigation';
import { useMemo, useState, type FormEvent } from 'react';
import { useFeedback } from '@/components/feedback/ConfirmProvider';
import { buttonClass } from '@/components/ui/Button';
import { DatePicker } from '@/components/ui/DatePicker';
import { SelectField } from '@/components/ui/SelectField';
import { apiRequest } from '@/lib/client-api';
import { formatDate } from '@/lib/format';
import type { SelectOption } from '@/types';
import {
  EMPLOYEE_CHANGE_TYPE_LABELS,
  EMPLOYEE_CHANGE_TYPES,
  FIELDS_BY_CHANGE_TYPE,
  TRACKED_FIELD_LABELS,
  type EmployeeChangeType,
  type TrackedField,
} from '@/types/employee-change';

export interface DecisionDialogProps {
  employeeId: number;
  employeeName: string;
  today: string;
  /** Gia tri hien tai cua tung truong (dang chuoi cho o nhap) va nhan hien thi */
  current: Record<TrackedField, { value: string; label: string }>;
  options: {
    department_id: SelectOption[];
    position_id: SelectOption[];
    manager_id: SelectOption[];
    employment_type: SelectOption[];
    status: SelectOption[];
  };
  /** Nguoi dung co duoc xem / sua truong luong */
  canEditSalary: boolean;
}

const MONEY_FIELDS: readonly TrackedField[] = ['base_salary', 'insurance_salary'];

const typeOptions: SelectOption[] = EMPLOYEE_CHANGE_TYPES.map((t) => ({ value: t, label: EMPLOYEE_CHANGE_TYPE_LABELS[t] }));

/** "18000000" -> "18.000.000" de de doc khi nhap */
function groupDigits(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  return digits ? Number(digits).toLocaleString('vi-VN') : '';
}

/**
 * Nut "Tao quyet dinh" + hop thoai: chon loai quyet dinh -> chi hien cac truong lien quan,
 * kem gia tri hien tai. Chi gui truong nguoi dung thuc su thay doi (khong ghi de quyet dinh khac dang cho).
 */
export function DecisionDialog({ employeeId, employeeName, today, current, options, canEditSalary }: DecisionDialogProps) {
  const router = useRouter();
  const { toast } = useFeedback();
  const [open, setOpen] = useState(false);
  const [type, setType] = useState<EmployeeChangeType>('promotion');
  const [decisionNo, setDecisionNo] = useState('');
  const [decisionDate, setDecisionDate] = useState(today);
  const [effectiveDate, setEffectiveDate] = useState(today);
  const [note, setNote] = useState('');
  const [attachment, setAttachment] = useState('');
  const [uploading, setUploading] = useState(false);
  const [values, setValues] = useState<Partial<Record<TrackedField, string>>>({});
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const fields = useMemo(
    () => FIELDS_BY_CHANGE_TYPE[type].filter((f) => canEditSalary || !MONEY_FIELDS.includes(f)),
    [type, canEditSalary],
  );
  const valueOf = (f: TrackedField): string => values[f] ?? current[f].value;
  const changed = fields.filter((f) => valueOf(f) !== current[f].value);
  const isFuture = effectiveDate > today;

  function reset(): void {
    setType('promotion');
    setDecisionNo('');
    setDecisionDate(today);
    setEffectiveDate(today);
    setNote('');
    setAttachment('');
    setValues({});
    setErrors({});
    setFormError(null);
  }

  function close(): void {
    setOpen(false);
    reset();
  }

  async function upload(file: File | undefined): Promise<void> {
    if (!file) return;
    setUploading(true);
    const fd = new FormData();
    fd.append('file', file);
    try {
      const res = await fetch('/api/uploads', { method: 'POST', body: fd });
      const json = (await res.json()) as { success: boolean; data?: { url: string }; error?: string };
      if (json.success && json.data) setAttachment(json.data.url);
      else toast(json.error ?? 'Không tải được tệp lên', 'error');
    } catch {
      toast('Không tải được tệp lên', 'error');
    }
    setUploading(false);
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    setErrors({});
    setFormError(null);
    if (changed.length === 0) {
      setFormError('Nhập ít nhất một giá trị mới khác giá trị hiện tại');
      return;
    }
    const payloadValues: Record<string, string | number | null> = {};
    for (const f of changed) {
      const v = valueOf(f);
      payloadValues[f] = v === '' ? null : MONEY_FIELDS.includes(f) || f.endsWith('_id') ? Number(v) : v;
    }
    setSubmitting(true);
    const res = await apiRequest<{ id: number; status: string }>(`/api/employees/${employeeId}/changes`, 'POST', {
      change_type: type,
      decision_no: decisionNo,
      decision_date: decisionDate || null,
      effective_date: effectiveDate,
      note,
      attachment_url: attachment || null,
      values: payloadValues,
    });
    setSubmitting(false);
    if (!res.success) {
      setFormError(res.error);
      setErrors(res.details ?? {});
      return;
    }
    toast(res.message ?? 'Đã tạo quyết định', 'success');
    close();
    router.refresh();
  }

  const fieldError = (name: string) =>
    (errors[name] ?? []).map((msg) => (
      <p key={msg} className="mt-1 text-xs text-red-600">
        {msg}
      </p>
    ));

  function renderInput(f: TrackedField) {
    const id = `dc-${f}`;
    if (MONEY_FIELDS.includes(f)) {
      return (
        <div className="relative">
          <input
            id={id}
            className="input pr-12"
            inputMode="numeric"
            value={groupDigits(valueOf(f))}
            placeholder={f === 'insurance_salary' ? 'Để trống: theo lương cơ bản' : undefined}
            onChange={(e) => setValues((v) => ({ ...v, [f]: e.target.value.replace(/\D/g, '') }))}
          />
          <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-slate-400">VNĐ</span>
        </div>
      );
    }
    const opts = options[f as keyof DecisionDialogProps['options']];
    return (
      <SelectField
        id={id}
        options={opts}
        value={valueOf(f)}
        clearable={f === 'manager_id' || f === 'department_id' || f === 'position_id'}
        placeholder="Chọn..."
        onChange={(v) => setValues((s) => ({ ...s, [f]: v }))}
      />
    );
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={buttonClass('primary', 'sm')}>
        + Tạo quyết định
      </button>
      <Dialog open={open} onClose={close} className="relative z-50">
        <DialogBackdrop transition className="fixed inset-0 bg-slate-900/40 transition-opacity duration-150 data-closed:opacity-0" />
        <div className="fixed inset-0 overflow-y-auto">
          <div className="flex min-h-full items-start justify-center p-4 sm:items-center sm:p-6">
            <DialogPanel
              transition
              className="w-full max-w-2xl rounded-xl bg-white shadow-xl transition duration-150 ease-out data-closed:scale-95 data-closed:opacity-0"
            >
              <div className="border-b border-slate-200 px-6 py-4">
                <DialogTitle className="text-base font-semibold text-slate-900">Tạo quyết định nhân sự</DialogTitle>
                <p className="mt-0.5 text-sm text-slate-500">
                  {employeeName} · Hiệu lực từ hôm nay trở về trước thì áp dụng ngay, ngày trong tương lai sẽ tự áp dụng khi đến hạn.
                </p>
              </div>
              <form onSubmit={onSubmit} className="space-y-6 px-6 py-5">
                {formError && <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{formError}</div>}

                <fieldset className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div className="md:col-span-2">
                    <label className="label" htmlFor="dc-type">
                      Loại quyết định<span className="text-red-500"> *</span>
                    </label>
                    <SelectField
                      id="dc-type"
                      options={typeOptions}
                      value={type}
                      clearable={false}
                      searchable={false}
                      onChange={(v) => {
                        setType((v || 'promotion') as EmployeeChangeType);
                        setValues({});
                        setErrors({});
                      }}
                    />
                    {fieldError('change_type')}
                  </div>
                  <div>
                    <label className="label" htmlFor="dc-no">
                      Số quyết định
                    </label>
                    <input id="dc-no" className="input" maxLength={50} value={decisionNo} placeholder="VD: 125/QĐ-NS" onChange={(e) => setDecisionNo(e.target.value)} />
                    {fieldError('decision_no')}
                  </div>
                  <div>
                    <label className="label" htmlFor="dc-signed">
                      Ngày ký
                    </label>
                    <DatePicker id="dc-signed" value={decisionDate} onChange={setDecisionDate} clearable />
                    {fieldError('decision_date')}
                  </div>
                  <div>
                    <label className="label" htmlFor="dc-effective">
                      Ngày hiệu lực<span className="text-red-500"> *</span>
                    </label>
                    <DatePicker id="dc-effective" value={effectiveDate} onChange={setEffectiveDate} />
                    {fieldError('effective_date')}
                  </div>
                  <div className="flex items-end">
                    <p
                      className={`w-full rounded-md px-3 py-2 text-xs ${isFuture ? 'bg-amber-50 text-amber-800' : 'bg-emerald-50 text-emerald-800'}`}
                    >
                      {isFuture
                        ? `Lên lịch: hồ sơ tự cập nhật vào ngày ${formatDate(effectiveDate)}.`
                        : 'Áp dụng ngay: hồ sơ được cập nhật khi lưu.'}
                    </p>
                  </div>
                </fieldset>

                <fieldset className="space-y-3">
                  <legend className="mb-2 text-sm font-semibold tracking-wide text-slate-500 uppercase">Nội dung thay đổi</legend>
                  {fields.length === 0 && <p className="text-sm text-slate-500">Bạn không có quyền điều chỉnh nội dung của loại quyết định này.</p>}
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    {fields.map((f) => {
                      const isChanged = changed.includes(f);
                      return (
                        <div key={f} className={`rounded-lg border p-3 ${isChanged ? 'border-brand-300 bg-brand-50/40' : 'border-slate-200'}`}>
                          <label className="label" htmlFor={`dc-${f}`}>
                            {TRACKED_FIELD_LABELS[f]} mới
                          </label>
                          {renderInput(f)}
                          <p className="mt-1 text-xs text-slate-500">
                            Hiện tại: <span className="font-medium text-slate-700">{current[f].label}</span>
                            {isChanged && <span className="ml-1 text-brand-700">· sẽ thay đổi</span>}
                          </p>
                          {fieldError(`values.${f}`)}
                        </div>
                      );
                    })}
                  </div>
                  {fieldError('values')}
                </fieldset>

                <fieldset className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div className="md:col-span-2">
                    <label className="label" htmlFor="dc-note">
                      Ghi chú
                    </label>
                    <textarea id="dc-note" className="input" rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
                  </div>
                  <div className="md:col-span-2">
                    <label className="label" htmlFor="dc-file">
                      Văn bản quyết định (tùy chọn)
                    </label>
                    <input
                      id="dc-file"
                      type="file"
                      disabled={uploading}
                      onChange={(e) => void upload(e.target.files?.[0])}
                      className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-md file:border-0 file:bg-brand-50 file:px-3 file:py-1.5 file:text-brand-700"
                    />
                    {uploading && <p className="mt-1 text-xs text-slate-500">Đang tải lên...</p>}
                    {attachment && (
                      <p className="mt-1 text-xs">
                        <a href={attachment} target="_blank" rel="noreferrer" className="text-brand-700 hover:underline">
                          Xem tệp đã tải
                        </a>
                        <button type="button" className="ml-3 text-red-600" onClick={() => setAttachment('')}>
                          Gỡ tệp
                        </button>
                      </p>
                    )}
                  </div>
                </fieldset>

                <div className="flex items-center gap-2 border-t border-slate-200 pt-4">
                  <button type="submit" disabled={submitting || uploading} className={`${buttonClass('primary')} disabled:opacity-60`}>
                    {submitting ? 'Đang lưu...' : isFuture ? 'Lên lịch quyết định' : 'Lưu và áp dụng'}
                  </button>
                  <button type="button" onClick={close} className={buttonClass('secondary')}>
                    Hủy
                  </button>
                </div>
              </form>
            </DialogPanel>
          </div>
        </div>
      </Dialog>
    </>
  );
}
