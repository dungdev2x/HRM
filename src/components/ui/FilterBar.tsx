import Link from 'next/link';
import { GetForm } from '@/components/navigation/GetForm';
import { T } from '@/components/providers/UiPrefsProvider';
import type { SelectOption } from '@/types';
import { FilterSearchInput } from './FilterSearchInput';
import { SelectField } from './SelectField';

export interface FilterField {
  name: string;
  label: string;
  type: 'search' | 'select' | 'date' | 'month' | 'number';
  options?: SelectOption[];
  placeholder?: string;
}

export interface FilterBarProps {
  fields: FilterField[];
  /** Gia tri hien tai tu searchParams */
  values: Record<string, string | string[] | undefined>;
  basePath: string;
  /** Tham so luon giu khi loc / xoa loc (vd { view: 'tree' }) */
  hidden?: Record<string, string>;
  /** Khong vien / dem (dat trong thanh tieu de) */
  bare?: boolean;
}

/** Thanh loc: form GET dieu huong phia client (SPA), van chay duoc khi chua tai JS */
export function FilterBar({ fields, values, basePath, hidden = {}, bare = false }: FilterBarProps) {
  const hiddenQuery = new URLSearchParams(hidden).toString();
  const clearHref = hiddenQuery ? `${basePath}?${hiddenQuery}` : basePath;
  const val = (name: string): string => {
    const v = values[name];
    return Array.isArray(v) ? (v[0] ?? '') : (v ?? '');
  };
  // Doi bo loc qua dieu huong client (vd "Xoa loc") -> tao lai form de cac o nhap nhan gia tri moi
  const formKey = fields.map((f) => `${f.name}=${val(f.name)}`).join('&');
  return (
    <GetForm key={formKey} action={basePath} data-tour="filter-bar" className={`group flex flex-wrap items-end gap-3 ${bare ? '' : 'border-b border-slate-200 px-5 py-3'}`}>
      {Object.entries(hidden).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      {fields.map((f) => (
        <div key={f.name} className={f.type === 'search' ? 'min-w-56 flex-1' : 'min-w-40'}>
          <label className="mb-1 block text-xs font-medium text-slate-500">{f.label}</label>
          {f.type === 'select' ? (
            <SelectField name={f.name} defaultValue={val(f.name)} options={f.options ?? []} filterMode />
          ) : (
            <FilterSearchInput
              name={f.name}
              type={f.type === 'search' ? 'text' : f.type}
              defaultValue={val(f.name)}
              placeholder={f.placeholder}
            />
          )}
        </div>
      ))}
      <div className="flex gap-2">
        <button type="submit" className="rounded-md bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 group-data-pending:opacity-60">
          <T k="filter.apply" />
        </button>
        <Link href={clearHref} className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm text-slate-600 hover:bg-slate-50">
          <T k="filter.clear" />
        </Link>
      </div>
    </GetForm>
  );
}
