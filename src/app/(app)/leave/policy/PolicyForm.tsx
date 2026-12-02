'use client';

import { useRouter } from 'next/navigation';
import { useMemo, useState, type ReactNode } from 'react';
import { useFeedback } from '@/components/feedback/ConfirmProvider';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { SelectField } from '@/components/ui/SelectField';
import { apiRequest } from '@/lib/client-api';
import {
  ACCRUAL_METHOD_LABELS,
  ACCRUAL_TIMING_LABELS,
  LEGAL_DEFAULT_POLICY,
  MONTH_COUNT_RULE_LABELS,
  ROUNDING_LABELS,
  SENIORITY_BASIS_LABELS,
} from '@/lib/leave-policy/defaults';
import { computeEntitlement, formatDays } from '@/lib/leave-policy/engine';
import type { AccrualPolicy } from '@/lib/leave-policy/types';
import type { ImpactSummary } from '@/services/leave-policy.service';

export type PolicyFormValues = AccrualPolicy & { name: string; notes: string | null; effective_year: number };

interface VersionItem {
  id: number;
  effective_year: number;
  name: string;
  updated_at: string;
  is_active: boolean;
}

export interface PolicyFormProps {
  leaveTypeId: number;
  leaveTypeName: string;
  /** Nam dung de xem truoc / tinh lai */
  year: number;
  initial: PolicyFormValues;
  hasPolicy: boolean;
  versions: VersionItem[];
}

function options<K extends string>(labels: Record<K, string>) {
  return (Object.keys(labels) as K[]).map((k) => ({ value: k, label: labels[k] }));
}

function signed(v: number): string {
  return `${v > 0 ? '+' : ''}${formatDays(v)}`;
}

/* ---------------------------- Thanh phan nho ---------------------------- */

function Section({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <Card title={title}>
      {description && <p className="-mt-1 mb-4 text-sm text-slate-500">{description}</p>}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">{children}</div>
    </Card>
  );
}

function Field({ label, hint, error, full, children }: { label: string; hint?: string; error?: string; full?: boolean; children: ReactNode }) {
  return (
    <div className={full ? 'md:col-span-2' : ''}>
      <label className="label">{label}</label>
      {children}
      {error ? <p className="mt-1 text-xs text-red-600">{error}</p> : hint ? <p className="mt-1 text-xs text-slate-500">{hint}</p> : null}
    </div>
  );
}

function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 md:col-span-2">
      <input type="checkbox" className="mt-0.5 h-4 w-4 rounded border-slate-300" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>
        <span className="block text-sm font-medium text-slate-800">{label}</span>
        {hint && <span className="block text-xs text-slate-500">{hint}</span>}
      </span>
    </label>
  );
}

function NumberInput({ value, onChange, step = 1, min, max, disabled, suffix }: { value: number | null; onChange: (v: number) => void; step?: number; min?: number; max?: number; disabled?: boolean; suffix?: string }) {
  return (
    <div className="flex items-center gap-2">
      <input
        type="number"
        className="input"
        value={value ?? ''}
        step={step}
        min={min}
        max={max}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value === '' ? 0 : Number(e.target.value))}
      />
      {suffix && <span className="shrink-0 text-sm text-slate-500">{suffix}</span>}
    </div>
  );
}

/* ------------------------------ Form chinh ------------------------------ */

export function PolicyForm({ leaveTypeId, leaveTypeName, year, initial, hasPolicy, versions }: PolicyFormProps) {
  const router = useRouter();
  const { confirm, toast } = useFeedback();
  const [v, setV] = useState<PolicyFormValues>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [impact, setImpact] = useState<ImpactSummary | null>(null);
  const [recalc, setRecalc] = useState(true);
  const [busy, setBusy] = useState(false);

  function set<K extends keyof PolicyFormValues>(key: K, value: PolicyFormValues[K]): void {
    setV((prev) => ({ ...prev, [key]: value }));
    setImpact(null);
  }

  const payload = () => ({ ...v, leave_type_id: leaveTypeId });

  function applyErrors(details?: Record<string, string[]>): void {
    const next: Record<string, string> = {};
    for (const [k, msgs] of Object.entries(details ?? {})) next[k.replace(/^policy\./, '')] = msgs[0];
    setErrors(next);
  }

  async function runPreview(): Promise<ImpactSummary | null> {
    setBusy(true);
    const res = await apiRequest<ImpactSummary>('/api/leave-policies/preview', 'POST', { policy: payload(), year });
    setBusy(false);
    if (!res.success) {
      applyErrors(res.details);
      toast(res.error, 'error');
      return null;
    }
    setErrors({});
    setImpact(res.data);
    return res.data;
  }

  async function save(): Promise<void> {
    const preview = impact ?? (await runPreview());
    if (!preview) return;
    const accepted = await confirm({
      title: 'Lưu chính sách phép năm',
      tone: preview.negativeCount > 0 ? 'warning' : 'primary',
      confirmLabel: recalc ? 'Lưu và tính lại' : 'Lưu chính sách',
      description: (
        <div className="space-y-2">
          <p>
            Phiên bản áp dụng từ năm <strong>{v.effective_year}</strong> cho loại phép “{leaveTypeName}”.
          </p>
          {recalc ? (
            <p>
              Áp dụng cho <strong>{preview.employees}</strong> nhân viên, tổng quỹ phép năm {year} thay đổi{' '}
              <strong>{signed(preview.totalDelta)} ngày</strong> ({formatDays(preview.totalBefore)} → {formatDays(preview.totalAfter)}).
            </p>
          ) : (
            <p>Quỹ phép hiện tại chưa thay đổi cho đến khi bạn tính lại.</p>
          )}
          {preview.negativeCount > 0 && (
            <p className="text-amber-700">
              {preview.negativeCount} nhân viên sẽ có số dư âm (đã nghỉ nhiều hơn số được hưởng). Số ngày đã nghỉ được giữ nguyên và được đánh dấu để nhân sự xem xét.
            </p>
          )}
        </div>
      ),
    });
    if (!accepted) return;
    setBusy(true);
    const res = await apiRequest<{ id: number }>('/api/leave-policies', 'PUT', { policy: payload(), recalculate_year: recalc ? year : null });
    setBusy(false);
    if (!res.success) {
      applyErrors(res.details);
      toast(res.error, 'error');
      return;
    }
    toast(res.message ?? 'Đã lưu chính sách', 'success');
    setImpact(null);
    router.refresh();
  }

  async function resetToLaw(): Promise<void> {
    const ok = await confirm({
      title: 'Khôi phục mặc định theo luật',
      description: 'Các tham số trên biểu mẫu được đặt lại theo Bộ luật Lao động 2019 và Nghị định 145/2020. Thay đổi chỉ được lưu khi bạn bấm “Lưu chính sách”.',
      confirmLabel: 'Khôi phục',
      tone: 'primary',
    });
    if (!ok) return;
    setV((prev) => ({ ...prev, ...LEGAL_DEFAULT_POLICY }));
    setImpact(null);
  }

  // Vi du minh hoa tinh ngay tren trinh duyet bang cung bo may tinh
  const examples = useMemo(() => {
    const engine: AccrualPolicy = { ...v };
    const cases: { label: string; hire: string; probation?: string }[] = [
      { label: 'Làm đủ năm, thâm niên 3 năm', hire: `${year - 3}-01-01` },
      { label: 'Đủ 5 năm thâm niên vào 15/07', hire: `${year - 5}-07-15` },
      { label: 'Thâm niên 10 năm', hire: `${year - 10}-01-01` },
      { label: 'Vào làm 10/06 (thử việc 2 tháng)', hire: `${year}-06-10`, probation: `${year}-08-09` },
    ];
    try {
      return cases.map((c) => {
        const r = computeEntitlement(engine, { hire_date: c.hire, probation_end: c.probation ?? null }, year, `${year}-06-30`);
        return { label: c.label, annual: r.annualEntitlement, usable: Math.max(0, r.usableNow) };
      });
    } catch {
      return [];
    }
  }, [v, year]);

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
      <div className="space-y-6 xl:col-span-2">
        {!hasPolicy && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            Loại phép này chưa có chính sách cho năm {year}. Biểu mẫu đang hiển thị giá trị mặc định theo luật; hệ thống tiếp tục dùng cách tính cũ cho đến khi bạn lưu.
          </div>
        )}

        <Section title="Thông tin chung">
          <Field label="Tên chính sách" error={errors.name} full>
            <input className="input" value={v.name} maxLength={150} onChange={(e) => set('name', e.target.value)} />
          </Field>
          <Field label="Áp dụng từ năm" hint="Lưu với năm khác để tạo phiên bản mới; các năm trước giữ chính sách cũ." error={errors.effective_year}>
            <NumberInput value={v.effective_year} onChange={(n) => set('effective_year', n)} min={2000} max={2100} />
          </Field>
          <Field label="Số ngày phép cơ bản / năm" hint="12 ngày (bình thường) · 14 ngày (nặng nhọc, độc hại; chưa thành niên; khuyết tật) · 16 ngày (đặc biệt nặng nhọc)" error={errors.base_days}>
            <NumberInput value={v.base_days} onChange={(n) => set('base_days', n)} step={0.5} min={0} max={30} suffix="ngày" />
          </Field>
        </Section>

        <Section title="Cách ghi nhận phép" description="Pháp luật không bắt buộc cách cấp; doanh nghiệp quy định trong nội quy lao động.">
          <Field label="Phương thức">
            <SelectField value={v.accrual_method} onChange={(x) => set('accrual_method', (x || 'upfront') as PolicyFormValues['accrual_method'])} options={options(ACCRUAL_METHOD_LABELS)} clearable={false} />
          </Field>
          <Field label="Thời điểm ghi nhận hằng tháng" hint={v.accrual_method === 'upfront' ? 'Chỉ áp dụng với phương thức cộng dồn hằng tháng' : 'Tác vụ chạy ngày 01 hằng tháng sẽ cập nhật quỹ phép'}>
            <SelectField
              value={v.accrual_timing}
              onChange={(x) => set('accrual_timing', (x || 'month_end') as PolicyFormValues['accrual_timing'])}
              options={options(ACCRUAL_TIMING_LABELS)}
              clearable={false}
              disabled={v.accrual_method === 'upfront'}
            />
          </Field>
        </Section>

        <Section title="Thâm niên" description="Điều 114 BLLĐ 2019: cứ đủ 05 năm làm việc cho một người sử dụng lao động thì được tăng thêm 01 ngày.">
          <Toggle checked={v.seniority_enabled} onChange={(x) => set('seniority_enabled', x)} label="Cộng phép theo thâm niên" />
          <Field label="Cứ đủ" error={errors.seniority_step_years}>
            <NumberInput value={v.seniority_step_years} onChange={(n) => set('seniority_step_years', n)} min={1} max={30} suffix="năm" disabled={!v.seniority_enabled} />
          </Field>
          <Field label="Được cộng thêm" error={errors.seniority_bonus_days}>
            <NumberInput value={v.seniority_bonus_days} onChange={(n) => set('seniority_bonus_days', n)} step={0.5} min={0} max={10} suffix="ngày" disabled={!v.seniority_enabled} />
          </Field>
          <Field label="Mốc tính thâm niên" full hint="Theo ngày vào làm: phần tăng thêm tính theo tỷ lệ các tháng còn lại kể từ tháng đủ năm.">
            <SelectField value={v.seniority_basis} onChange={(x) => set('seniority_basis', (x || 'anniversary') as PolicyFormValues['seniority_basis'])} options={options(SENIORITY_BASIS_LABELS)} clearable={false} disabled={!v.seniority_enabled} />
          </Field>
        </Section>

        <Section title="Tỷ lệ theo tháng làm việc" description="Người làm việc chưa đủ 12 tháng trong năm được hưởng phép theo tỷ lệ số tháng làm việc (khoản 2 Điều 113 BLLĐ 2019).">
          <Toggle checked={v.proration_enabled} onChange={(x) => set('proration_enabled', x)} label="Tính theo tỷ lệ khi vào làm hoặc nghỉ việc trong năm" />
          <Field label="Cách tính một tháng làm việc" full={v.month_count_rule !== 'min_days'}>
            <SelectField value={v.month_count_rule} onChange={(x) => set('month_count_rule', (x || 'half_workdays') as PolicyFormValues['month_count_rule'])} options={options(MONTH_COUNT_RULE_LABELS)} clearable={false} disabled={!v.proration_enabled} />
          </Field>
          {v.month_count_rule === 'min_days' && (
            <Field label="Số ngày công tối thiểu" error={errors.month_min_days}>
              <NumberInput value={v.month_min_days} onChange={(n) => set('month_min_days', n)} min={1} max={31} suffix="ngày" disabled={!v.proration_enabled} />
            </Field>
          )}
          <Toggle
            checked={v.unpaid_reduces_service}
            onChange={(x) => set('unpaid_reduces_service', x)}
            label="Nghỉ không lương vượt hạn mức bị trừ khỏi thời gian làm việc"
            hint="Theo Điều 65 NĐ 145/2020, nghỉ không lương được đồng ý, cộng dồn không quá 01 tháng/năm vẫn được tính là thời gian làm việc."
          />
          <Field label="Hạn mức nghỉ không lương được tính là thời gian làm việc" hint="Ngày làm việc, cộng dồn trong năm (≈ 01 tháng)" error={errors.unpaid_grace_days}>
            <NumberInput value={v.unpaid_grace_days} onChange={(n) => set('unpaid_grace_days', n)} min={0} max={366} suffix="ngày/năm" disabled={!v.unpaid_reduces_service} />
          </Field>
        </Section>

        <Section title="Thử việc">
          <Toggle
            checked={v.probation_accrues}
            onChange={(x) => set('probation_accrues', x)}
            label="Tính thời gian thử việc để hưởng phép"
            hint="Điều 65 NĐ 145/2020: thời gian thử việc được tính nếu người lao động tiếp tục làm việc sau khi hết thử việc."
          />
          <Toggle
            checked={v.probation_usable}
            onChange={(x) => set('probation_usable', x)}
            label="Cho phép sử dụng phép trong thời gian thử việc"
            hint="Nếu tắt: phép vẫn được tích lũy nhưng chỉ được nghỉ từ ngày sau khi kết thúc thử việc."
          />
        </Section>

        <Section title="Làm tròn">
          <Field label="Quy tắc làm tròn" full hint="Khoản 1 Điều 66 NĐ 145/2020: phần thập phân từ 0,5 trở lên làm tròn lên 1 ngày.">
            <SelectField value={v.rounding} onChange={(x) => set('rounding', (x || 'whole') as PolicyFormValues['rounding'])} options={options(ROUNDING_LABELS)} clearable={false} />
          </Field>
        </Section>

        <Section title="Chuyển phép sang năm sau" description="Khoản 4 Điều 113 BLLĐ 2019 cho phép thỏa thuận nghỉ gộp tối đa 03 năm một lần; mức chuyển và thời hạn do doanh nghiệp quy định.">
          <Toggle checked={v.carry_over_enabled} onChange={(x) => set('carry_over_enabled', x)} label="Cho phép chuyển phép chưa nghỉ sang năm sau" />
          <Field label="Số ngày chuyển tối đa" error={errors.carry_over_max_days}>
            <NumberInput value={v.carry_over_max_days} onChange={(n) => set('carry_over_max_days', n)} step={0.5} min={0} max={60} suffix="ngày" disabled={!v.carry_over_enabled} />
          </Field>
          <Field label="Hạn sử dụng phép chuyển sang (ngày/tháng năm sau)" hint="Để trống cả hai ô nếu không giới hạn thời hạn" error={errors.carry_over_expiry_day ?? errors.carry_over_expiry_month}>
            <div className="flex items-center gap-2">
              <input
                type="number"
                className="input"
                placeholder="Ngày"
                min={1}
                max={31}
                disabled={!v.carry_over_enabled}
                value={v.carry_over_expiry_day ?? ''}
                onChange={(e) => set('carry_over_expiry_day', e.target.value === '' ? null : Number(e.target.value))}
              />
              <span className="text-slate-400">/</span>
              <input
                type="number"
                className="input"
                placeholder="Tháng"
                min={1}
                max={12}
                disabled={!v.carry_over_enabled}
                value={v.carry_over_expiry_month ?? ''}
                onChange={(e) => set('carry_over_expiry_month', e.target.value === '' ? null : Number(e.target.value))}
              />
            </div>
          </Field>
        </Section>

        <Section title="Ứng trước phép (số dư âm)">
          <Toggle checked={v.allow_negative} onChange={(x) => set('allow_negative', x)} label="Cho phép nghỉ vượt số ngày phép hiện có" hint="Khi tắt, đơn nghỉ vượt số dư sẽ bị từ chối ngay khi tạo." />
          <Field label="Số ngày được ứng tối đa" error={errors.max_negative_days}>
            <NumberInput value={v.max_negative_days} onChange={(n) => set('max_negative_days', n)} step={0.5} min={0} max={30} suffix="ngày" disabled={!v.allow_negative} />
          </Field>
        </Section>

        <Card title="Ghi chú">
          <textarea className="input min-h-20" maxLength={500} value={v.notes ?? ''} onChange={(e) => set('notes', e.target.value || null)} placeholder="Căn cứ nội quy, quyết định ban hành…" />
        </Card>

        {impact && <ImpactPanel impact={impact} />}

        <div className="card sticky bottom-4 z-10 flex flex-wrap items-center justify-between gap-3 px-5 py-3 shadow-lg">
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" className="h-4 w-4 rounded border-slate-300" checked={recalc} onChange={(e) => setRecalc(e.target.checked)} />
            Tính lại quỹ phép năm {year} ngay sau khi lưu
          </label>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="ghost" onClick={resetToLaw} disabled={busy}>
              Khôi phục mặc định theo luật
            </Button>
            <Button type="button" variant="secondary" onClick={() => void runPreview()} disabled={busy}>
              Xem trước tác động
            </Button>
            <Button type="button" onClick={() => void save()} disabled={busy}>
              {busy ? 'Đang xử lý…' : 'Lưu chính sách'}
            </Button>
          </div>
        </div>
      </div>

      <aside className="space-y-6">
        <LegalPanel />
        <Card title="Ví dụ với cấu hình hiện tại">
          <p className="mb-3 text-xs text-slate-500">Tính tức thì trên trình duyệt bằng cùng bộ máy tính phép, mốc xem 30/06/{year}.</p>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-slate-500">
                <th className="pb-2 font-medium">Trường hợp</th>
                <th className="pb-2 text-right font-medium">Cả năm</th>
                <th className="pb-2 text-right font-medium">Dùng được</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {examples.map((e) => (
                <tr key={e.label}>
                  <td className="py-2 pr-2 text-slate-700">{e.label}</td>
                  <td className="py-2 text-right font-semibold">{formatDays(e.annual)}</td>
                  <td className="py-2 text-right">{formatDays(e.usable)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
        {versions.length > 0 && (
          <Card title="Các phiên bản">
            <ul className="space-y-2 text-sm">
              {versions.map((ver) => (
                <li key={ver.id} className="flex items-center justify-between gap-2">
                  <span className="text-slate-700">{ver.name}</span>
                  <Badge tone={ver.effective_year === initial.effective_year ? 'blue' : 'gray'}>Từ {ver.effective_year}</Badge>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </aside>
    </div>
  );
}

/* ------------------------------ Xem truoc ------------------------------ */

function ImpactPanel({ impact }: { impact: ImpactSummary }) {
  const changed = impact.rows.filter((r) => r.delta !== 0 || !r.has_balance || r.negative).sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
  const [y, m, d] = impact.asOf.split('-');
  return (
    <Card title="Xem trước tác động">
      <p className="text-sm text-slate-700">
        Áp dụng cho <strong>{impact.employees}</strong> nhân viên, tổng quỹ phép năm {impact.year} thay đổi{' '}
        <strong className={impact.totalDelta < 0 ? 'text-red-600' : 'text-emerald-700'}>{signed(impact.totalDelta)} ngày</strong> ({formatDays(impact.totalBefore)} →{' '}
        {formatDays(impact.totalAfter)}), tính đến ngày {`${d}/${m}/${y}`}.
      </p>
      <p className="mt-1 text-xs text-slate-500">
        {impact.changed} nhân viên thay đổi{impact.negativeCount ? ` · ${impact.negativeCount} nhân viên sẽ có số dư âm (được đánh dấu, không trừ ngày đã nghỉ)` : ''}.
      </p>
      {changed.length > 0 && (
        <div className="mt-4 max-h-80 overflow-auto">
          <table className="table-base">
            <thead>
              <tr>
                <th className="text-left">Nhân viên</th>
                <th className="text-right">Hiện tại</th>
                <th className="text-right">Sau khi áp dụng</th>
                <th className="text-right">Chênh lệch</th>
                <th className="text-right">Đã dùng</th>
                <th className="text-right">Số dư</th>
              </tr>
            </thead>
            <tbody>
              {changed.map((r) => (
                <tr key={r.employee_id}>
                  <td>
                    {r.employee_name} <span className="text-xs text-slate-400">({r.employee_code})</span>
                    {!r.has_balance && <span className="ml-2"><Badge tone="blue">Tạo mới</Badge></span>}
                  </td>
                  <td className="text-right">{formatDays(r.current_entitled)}</td>
                  <td className="text-right">{formatDays(r.new_entitled)}</td>
                  <td className={`text-right font-medium ${r.delta < 0 ? 'text-red-600' : r.delta > 0 ? 'text-emerald-700' : ''}`}>{signed(r.delta)}</td>
                  <td className="text-right">{formatDays(r.used_days)}</td>
                  <td className={`text-right ${r.negative ? 'font-semibold text-red-600' : ''}`}>{formatDays(r.balance_after)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

/* --------------------------- Can cu phap ly --------------------------- */

function LegalPanel() {
  const items: { ref: string; text: string }[] = [
    { ref: 'Khoản 1 Điều 113 BLLĐ 2019', text: 'Làm việc đủ 12 tháng được nghỉ 12 ngày (bình thường); 14 ngày (chưa thành niên, khuyết tật, nặng nhọc, độc hại, nguy hiểm); 16 ngày (đặc biệt nặng nhọc, độc hại, nguy hiểm).' },
    { ref: 'Khoản 2 Điều 113 BLLĐ 2019', text: 'Làm việc chưa đủ 12 tháng thì số ngày nghỉ hằng năm theo tỷ lệ tương ứng với số tháng làm việc.' },
    { ref: 'Khoản 3 Điều 113 BLLĐ 2019', text: 'Thôi việc, mất việc mà chưa nghỉ hoặc chưa nghỉ hết thì được thanh toán tiền lương cho những ngày chưa nghỉ.' },
    { ref: 'Khoản 4 Điều 113 BLLĐ 2019', text: 'Có thể thỏa thuận nghỉ hằng năm thành nhiều lần hoặc nghỉ gộp tối đa 03 năm một lần.' },
    { ref: 'Điều 114 BLLĐ 2019', text: 'Cứ đủ 05 năm làm việc cho một người sử dụng lao động thì số ngày nghỉ hằng năm được tăng thêm tương ứng 01 ngày.' },
    { ref: 'Điều 65 NĐ 145/2020', text: 'Được coi là thời gian làm việc: thử việc (nếu tiếp tục làm việc), nghỉ việc riêng có hưởng lương, nghỉ không lương được đồng ý cộng dồn không quá 01 tháng/năm, nghỉ ốm cộng dồn không quá 02 tháng/năm, nghỉ thai sản…' },
    { ref: 'Khoản 1 Điều 66 NĐ 145/2020', text: 'Số ngày nghỉ = (số ngày nghỉ hằng năm + số ngày tăng thêm theo thâm niên) / 12 × số tháng làm việc thực tế; phần thập phân từ 0,5 làm tròn lên.' },
    { ref: 'Khoản 2 Điều 66 NĐ 145/2020', text: 'Tháng làm việc chưa trọn: nếu ngày làm việc và ngày nghỉ có hưởng lương từ 50% số ngày làm việc bình thường của tháng thì được tính là 01 tháng.' },
  ];
  return (
    <Card title="Căn cứ pháp lý">
      <ul className="space-y-3">
        {items.map((it) => (
          <li key={it.ref}>
            <p className="text-xs font-semibold text-brand-700">{it.ref}</p>
            <p className="mt-0.5 text-sm text-slate-600">{it.text}</p>
          </li>
        ))}
      </ul>
      <p className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-500">
        Cách cấp (đầu năm/cộng dồn), mức và thời hạn chuyển phép, ứng trước phép là quy định nội bộ của doanh nghiệp, cần được ghi trong nội quy lao động hoặc thỏa ước lao động tập thể.
      </p>
    </Card>
  );
}
