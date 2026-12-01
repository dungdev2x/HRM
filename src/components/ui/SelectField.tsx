'use client';

import {
  Combobox,
  ComboboxButton,
  ComboboxInput,
  ComboboxOption,
  ComboboxOptions,
  Listbox,
  ListboxButton,
  ListboxOption,
  ListboxOptions,
} from '@headlessui/react';
import { useMemo, useState } from 'react';
import { useT } from '@/components/providers/UiPrefsProvider';
import type { SelectOption } from '@/types';

/** Danh sach dai hon nguong nay se co o tim kiem */
const SEARCH_THRESHOLD = 8;
/** So dong toi da hien thi khi tim kiem (tranh render qua nhieu) */
const MAX_RESULTS = 200;

export interface SelectFieldProps {
  id?: string;
  /** Ten truong: neu co, sinh input an de gui cung form HTML (vd FilterBar) */
  name?: string;
  options: SelectOption[];
  /** Gia tri dang dieu khien (controlled); '' = chua chon */
  value?: string;
  /** Gia tri ban dau khi dung khong dieu khien (uncontrolled) */
  defaultValue?: string;
  onChange?: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  /** Cho phep bo chon (mac dinh: co) */
  clearable?: boolean;
  /** Bat/tat o tim kiem; mac dinh tu bat khi nhieu lua chon */
  searchable?: boolean;
  /** Nhan cua lua chon rong, vd 'Tất cả' trong bo loc */
  emptyLabel?: string;
  /** Dung trong thanh loc: lua chon rong hien "Tất cả" */
  filterMode?: boolean;
  /** Kich thuoc: md (form) hoac sm (gon, dung trong the/bang) */
  size?: 'sm' | 'md';
}

/** Bo dau tieng Viet de tim kiem khong dau: "Đặng Quốc Huy" -> "dang quoc huy" */
export function normalizeSearchText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

interface NormalizedOption {
  value: string;
  label: string;
  search: string;
}

const PANEL_CLASS =
  'z-50 max-h-64 overflow-auto rounded-md border border-slate-200 bg-white py-1 text-sm shadow-lg ' +
  '[--anchor-gap:4px] focus:outline-none transition duration-100 ease-out data-closed:opacity-0';

const OPTION_CLASS =
  'group flex cursor-pointer items-center gap-2 px-3 py-1.5 text-slate-700 select-none ' +
  'data-focus:bg-brand-50 data-focus:text-brand-700 data-selected:font-medium data-disabled:opacity-50';

function ChevronIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" className="h-4 w-4">
      <path
        fillRule="evenodd"
        d="M5.22 8.22a.75.75 0 0 1 1.06 0L10 11.94l3.72-3.72a.75.75 0 1 1 1.06 1.06l-4.25 4.25a.75.75 0 0 1-1.06 0L5.22 9.28a.75.75 0 0 1 0-1.06Z"
        clipRule="evenodd"
      />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="currentColor"
      aria-hidden="true"
      className="invisible h-4 w-4 shrink-0 text-brand-600 group-data-selected:visible"
    >
      <path
        fillRule="evenodd"
        d="M16.7 5.3a1 1 0 0 1 0 1.4l-8 8a1 1 0 0 1-1.4 0l-4-4a1 1 0 1 1 1.4-1.4L8 12.58l7.3-7.3a1 1 0 0 1 1.4 0Z"
        clipRule="evenodd"
      />
    </svg>
  );
}

/**
 * O chon dung chung thay cho <select> goc cua trinh duyet.
 * - It lua chon: dropdown (Listbox).
 * - Nhieu lua chon: co o tim kiem, ho tro go khong dau (Combobox).
 */
export function SelectField({
  id,
  name,
  options,
  value,
  defaultValue = '',
  onChange,
  placeholder,
  disabled = false,
  clearable = true,
  searchable,
  emptyLabel,
  size = 'md',
  filterMode = false,
}: SelectFieldProps) {
  const t = useT();
  // Lop tien ich (utilities) ghi de padding/co chu cua .input (components)
  const sizeClass = size === 'sm' ? 'py-1 pl-2 text-xs' : '';
  const [inner, setInner] = useState<string>(defaultValue);
  const current = value ?? inner;
  const [query, setQuery] = useState('');

  const normalized = useMemo<NormalizedOption[]>(
    () => options.map((o) => ({ value: String(o.value), label: o.label, search: normalizeSearchText(o.label) })),
    [options],
  );
  const labelOf = (v: string): string => normalized.find((o) => o.value === v)?.label ?? '';
  const selected = normalized.find((o) => o.value === current);
  const useSearch = searchable ?? normalized.length > SEARCH_THRESHOLD;
  const clearLabel = emptyLabel ?? (filterMode ? t('common.all') : (placeholder ?? t('select.placeholder')));

  const change = (next: string | null): void => {
    const v = next ?? '';
    if (value === undefined) setInner(v);
    onChange?.(v);
  };

  if (!useSearch) {
    return (
      <Listbox value={current} onChange={change} name={name} disabled={disabled}>
        <div className="relative">
          <ListboxButton id={id} className={`input relative pr-9 text-left ${sizeClass} ${selected ? '' : 'text-slate-400'}`}>
            <span className="block truncate">{selected?.label ?? clearLabel}</span>
            <span className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-2.5 text-slate-400">
              <ChevronIcon />
            </span>
          </ListboxButton>
          <ListboxOptions anchor="bottom start" transition className={`${PANEL_CLASS} w-(--button-width)`}>
            {clearable && (
              <ListboxOption value="" className={`${OPTION_CLASS} text-slate-400`}>
                <CheckIcon />
                <span className="truncate">{clearLabel}</span>
              </ListboxOption>
            )}
            {normalized.map((o) => (
              <ListboxOption key={o.value} value={o.value} className={OPTION_CLASS}>
                <CheckIcon />
                <span className="truncate">{o.label}</span>
              </ListboxOption>
            ))}
          </ListboxOptions>
        </div>
      </Listbox>
    );
  }

  const term = normalizeSearchText(query.trim());
  const filtered = term ? normalized.filter((o) => o.search.includes(term)) : normalized;

  return (
    <Combobox
      value={current}
      onChange={change}
      onClose={() => setQuery('')}
      name={name}
      disabled={disabled}
      immediate
    >
      <div className="relative">
        <ComboboxInput
          id={id}
          className={`input pr-9 ${sizeClass}`}
          placeholder={selected ? undefined : clearLabel}
          displayValue={(v: string | null) => (v ? labelOf(v) : '')}
          onChange={(e) => setQuery(e.target.value)}
          autoComplete="off"
        />
        <ComboboxButton className="absolute inset-y-0 right-0 flex items-center pr-2.5 text-slate-400">
          <ChevronIcon />
        </ComboboxButton>
      </div>
      <ComboboxOptions anchor="bottom start" transition className={`${PANEL_CLASS} w-(--input-width)`}>
        {clearable && !term && (
          <ComboboxOption value="" className={`${OPTION_CLASS} text-slate-400`}>
            <CheckIcon />
            <span className="truncate">{clearLabel}</span>
          </ComboboxOption>
        )}
        {filtered.slice(0, MAX_RESULTS).map((o) => (
          <ComboboxOption key={o.value} value={o.value} className={OPTION_CLASS}>
            <CheckIcon />
            <span className="truncate">{o.label}</span>
          </ComboboxOption>
        ))}
        {filtered.length === 0 && <div className="px-3 py-2 text-slate-400">{t('select.no_results')}</div>}
        {filtered.length > MAX_RESULTS && (
          <div className="px-3 py-2 text-xs text-slate-400">{t('select.narrow', { count: filtered.length })}</div>
        )}
      </ComboboxOptions>
    </Combobox>
  );
}
