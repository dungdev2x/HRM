'use client';

import { SelectField } from '@/components/ui/SelectField';
import {
  COMBINATOR_LABELS,
  LIST_OPERATORS,
  MAX_RULES_PER_CONDITION,
  OPERATOR_LABELS,
  OPERATORS_BY_TYPE,
  optionsOf,
  type ConditionFieldDef,
  type ConditionNodeData,
  type ConditionRule,
  type OptionCatalog,
  type RuleValue,
} from '@/lib/approval-graph';

export interface ConditionRulesEditorProps {
  data: ConditionNodeData;
  fields: ConditionFieldDef[];
  catalog: OptionCatalog;
  onChange: (data: ConditionNodeData) => void;
}

/** Gia tri mac dinh khi doi truong / toan tu */
function defaultValue(field: ConditionFieldDef | undefined, operator: ConditionRule['operator']): RuleValue {
  if (!field) return null;
  if (LIST_OPERATORS.has(operator)) return [];
  if (field.type === 'boolean') return true;
  return null;
}

const numberFormat = new Intl.NumberFormat('vi-VN');

/** O nhap gia tri phu hop kieu truong + toan tu */
export function RuleValueInput({
  field,
  rule,
  catalog,
  onChange,
  ariaLabel,
}: {
  field: ConditionFieldDef | undefined;
  rule: ConditionRule;
  catalog: OptionCatalog;
  onChange: (value: RuleValue) => void;
  ariaLabel: string;
}) {
  if (!field) return <input className="input" disabled placeholder="Chọn trường trước" aria-label={ariaLabel} />;
  const isList = LIST_OPERATORS.has(rule.operator);
  const options = optionsOf(field, catalog);

  if (field.type === 'boolean') {
    return (
      <SelectField
        size="sm"
        options={[
          { value: 'true', label: 'Có' },
          { value: 'false', label: 'Không' },
        ]}
        value={rule.value === false || rule.value === 'false' ? 'false' : 'true'}
        onChange={(v) => onChange(v === 'true')}
        clearable={false}
        searchable={false}
      />
    );
  }

  if (field.type === 'enum' && isList) {
    const selected = new Set((Array.isArray(rule.value) ? rule.value : []).map(String));
    return (
      <div className="max-h-40 space-y-1 overflow-y-auto rounded-lg border border-slate-200 bg-white p-2" role="group" aria-label={ariaLabel}>
        {options.length === 0 && <p className="text-xs text-slate-400">Chưa có danh mục</p>}
        {options.map((o) => (
          <label key={o.value} className="flex items-center gap-2 text-xs text-slate-700">
            <input
              type="checkbox"
              className="h-3.5 w-3.5"
              checked={selected.has(o.value)}
              onChange={(e) => {
                const next = new Set(selected);
                if (e.target.checked) next.add(o.value);
                else next.delete(o.value);
                onChange([...next]);
              }}
            />
            {o.label}
          </label>
        ))}
      </div>
    );
  }

  if (field.type === 'enum') {
    return <SelectField size="sm" options={options} value={rule.value === null ? '' : String(rule.value)} onChange={(v) => onChange(v || null)} placeholder="Chọn giá trị" />;
  }

  if (isList) {
    // So / chuoi: nhap danh sach cach nhau boi dau phay
    const text = Array.isArray(rule.value) ? rule.value.join(', ') : String(rule.value ?? '');
    return (
      <input
        className="input py-1.5 text-xs"
        aria-label={ariaLabel}
        value={text}
        placeholder="Các giá trị, cách nhau bởi dấu phẩy"
        onChange={(e) => {
          const parts = e.target.value.split(',').map((p) => p.trim());
          onChange(parts.filter(Boolean).length ? (field.type === 'text' ? parts.filter(Boolean) : parts.filter(Boolean).map((p) => (Number.isFinite(Number(p)) ? Number(p) : p))) : []);
        }}
      />
    );
  }

  if (field.type === 'money') {
    const n = rule.value === null || rule.value === '' ? '' : numberFormat.format(Number(rule.value));
    return (
      <div className="relative">
        <input
          className="input py-1.5 pr-7 text-xs"
          inputMode="numeric"
          aria-label={ariaLabel}
          value={n}
          placeholder="0"
          onChange={(e) => {
            const digits = e.target.value.replace(/[^\d]/g, '');
            onChange(digits ? Number(digits) : null);
          }}
        />
        <span className="pointer-events-none absolute inset-y-0 right-2 flex items-center text-xs text-slate-400">₫</span>
      </div>
    );
  }

  if (field.type === 'number') {
    return (
      <div className="relative">
        <input
          className="input py-1.5 pr-12 text-xs"
          type="number"
          step="any"
          aria-label={ariaLabel}
          value={rule.value === null ? '' : String(rule.value)}
          onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))}
        />
        {field.unit && <span className="pointer-events-none absolute inset-y-0 right-2 flex items-center text-xs text-slate-400">{field.unit}</span>}
      </div>
    );
  }

  return <input className="input py-1.5 text-xs" aria-label={ariaLabel} value={String(rule.value ?? '')} onChange={(e) => onChange(e.target.value)} />;
}

/** Bo dung luat dieu kien: [truong] [toan tu] [gia tri], ket hop VA / HOAC */
export function ConditionRulesEditor({ data, fields, catalog, onChange }: ConditionRulesEditorProps) {
  const fieldOptions = fields.map((f) => ({ value: f.key, label: f.unit ? `${f.label} (${f.unit})` : f.label }));
  const setRule = (i: number, patch: Partial<ConditionRule>): void =>
    onChange({ ...data, rules: data.rules.map((r, idx) => (idx === i ? { ...r, ...patch } : r)) });

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-slate-600">Kết hợp các luật</span>
        <div className="inline-flex rounded-lg border border-slate-200 p-0.5" role="radiogroup" aria-label="Kết hợp các luật">
          {(['and', 'or'] as const).map((c) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={data.combinator === c}
              onClick={() => onChange({ ...data, combinator: c })}
              className={`rounded-md px-3 py-1 text-xs font-semibold ${data.combinator === c ? 'bg-brand-600 text-white' : 'text-slate-500 hover:bg-slate-100'}`}
            >
              {COMBINATOR_LABELS[c]}
            </button>
          ))}
        </div>
      </div>
      <p className="text-xs text-slate-500">
        {data.combinator === 'and' ? 'Đi nhánh “Có” khi TẤT CẢ các luật đều đúng.' : 'Đi nhánh “Có” khi ÍT NHẤT MỘT luật đúng.'}
      </p>

      <ol className="space-y-2">
        {data.rules.map((rule, i) => {
          const field = fields.find((f) => f.key === rule.field);
          const ops = field ? OPERATORS_BY_TYPE[field.type] : [];
          return (
            <li key={i} className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                  {i > 0 ? `${COMBINATOR_LABELS[data.combinator]} · ` : ''}Luật {i + 1}
                </span>
                <button
                  type="button"
                  onClick={() => onChange({ ...data, rules: data.rules.filter((_, idx) => idx !== i) })}
                  className="rounded px-1.5 text-xs text-red-600 hover:bg-red-50"
                  aria-label={`Xóa luật ${i + 1}`}
                >
                  Xóa
                </button>
              </div>
              <SelectField
                size="sm"
                options={fieldOptions}
                value={rule.field}
                placeholder="Chọn trường dữ liệu"
                clearable={false}
                onChange={(v) => {
                  const f = fields.find((x) => x.key === v);
                  const op = f && OPERATORS_BY_TYPE[f.type].includes(rule.operator) ? rule.operator : (f ? OPERATORS_BY_TYPE[f.type][0] : 'eq');
                  setRule(i, { field: v, operator: op, value: defaultValue(f, op) });
                }}
              />
              <div className="grid grid-cols-[96px_1fr] items-start gap-2">
                <SelectField
                  size="sm"
                  options={ops.map((o) => ({ value: o, label: OPERATOR_LABELS[o] }))}
                  value={rule.operator}
                  clearable={false}
                  searchable={false}
                  disabled={!field}
                  onChange={(v) => {
                    const op = v as ConditionRule['operator'];
                    const listChanged = LIST_OPERATORS.has(op) !== LIST_OPERATORS.has(rule.operator);
                    setRule(i, { operator: op, ...(listChanged ? { value: defaultValue(field, op) } : {}) });
                  }}
                />
                <RuleValueInput field={field} rule={rule} catalog={catalog} onChange={(value) => setRule(i, { value })} ariaLabel={`Giá trị luật ${i + 1}`} />
              </div>
              {field?.description && <p className="text-[11px] text-slate-400">{field.description}</p>}
            </li>
          );
        })}
      </ol>
      <button
        type="button"
        disabled={data.rules.length >= MAX_RULES_PER_CONDITION}
        onClick={() => {
          const first = fields[0];
          const op = first ? OPERATORS_BY_TYPE[first.type][0] : 'gt';
          onChange({ ...data, rules: [...data.rules, { field: first?.key ?? '', operator: op, value: defaultValue(first, op) }] });
        }}
        className="w-full rounded-lg border border-dashed border-slate-300 py-1.5 text-xs font-medium text-slate-600 hover:border-brand-400 hover:text-brand-700 disabled:opacity-50"
      >
        + Thêm luật
      </button>
    </div>
  );
}
