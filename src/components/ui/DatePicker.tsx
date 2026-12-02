'use client';

import { Popover, PopoverButton, PopoverPanel } from '@headlessui/react';
import { useMemo, useState } from 'react';

/**
 * O chon ngay (YYYY-MM-DD) hoac thang (YYYY-MM) thay cho <input type="date|month"> mac dinh cua trinh duyet.
 * - Hien thi dd/mm/yyyy, tuan bat dau thu Hai, nhan tieng Viet
 * - Bam tieu de de chuyen sang chon thang / nam
 * - Co the dung trong form thuong (thuoc tinh name -> input an) hoac dieu khien (value + onChange)
 * - Bang lich tu dinh vi noi (anchor) nen khong bi cat trong bang / modal co overflow
 */
export interface DatePickerProps {
  value: string;
  onChange?: (value: string) => void;
  /** Ten truong khi dung trong <form> (gui gia tri qua input an) */
  name?: string;
  id?: string;
  mode?: 'date' | 'month';
  placeholder?: string;
  disabled?: boolean;
  /** Gioi han YYYY-MM-DD (hoac YYYY-MM voi mode month) */
  min?: string;
  max?: string;
  clearable?: boolean;
  className?: string;
  'aria-invalid'?: boolean;
}

const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const MONTHS = ['Tháng 1', 'Tháng 2', 'Tháng 3', 'Tháng 4', 'Tháng 5', 'Tháng 6', 'Tháng 7', 'Tháng 8', 'Tháng 9', 'Tháng 10', 'Tháng 11', 'Tháng 12'];

const pad = (n: number): string => String(n).padStart(2, '0');
const iso = (y: number, m: number, d: number): string => `${y}-${pad(m + 1)}-${pad(d)}`;

/** Ngay hom nay theo gio Viet Nam */
function todayParts(): { y: number; m: number; d: number } {
  const s = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const [y, m, d] = s.split('-').map(Number);
  return { y, m: m - 1, d };
}

function parse(value: string): { y: number; m: number; d: number } | null {
  const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?/.exec(value ?? '');
  if (!m) return null;
  return { y: Number(m[1]), m: Number(m[2]) - 1, d: Number(m[3] ?? 1) };
}

function display(value: string, mode: 'date' | 'month'): string {
  const p = parse(value);
  if (!p) return '';
  return mode === 'month' ? `${pad(p.m + 1)}/${p.y}` : `${pad(p.d)}/${pad(p.m + 1)}/${p.y}`;
}

function CalendarIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-[18px] w-[18px]" aria-hidden="true">
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M8 3v4M16 3v4M3 10h18" />
    </svg>
  );
}

function Chevron({ dir }: { dir: 'left' | 'right' }) {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" className="h-4 w-4" aria-hidden="true">
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d={dir === 'left' ? 'M12.8 5.2a.75.75 0 0 1 0 1.06L9.06 10l3.74 3.74a.75.75 0 1 1-1.06 1.06l-4.27-4.27a.75.75 0 0 1 0-1.06l4.27-4.27a.75.75 0 0 1 1.06 0z' : 'M7.2 14.8a.75.75 0 0 1 0-1.06L10.94 10 7.2 6.26a.75.75 0 1 1 1.06-1.06l4.27 4.27a.75.75 0 0 1 0 1.06L8.26 14.8a.75.75 0 0 1-1.06 0z'}
      />
    </svg>
  );
}

const NAV_BTN = 'flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 disabled:opacity-30';

export function DatePicker({
  value,
  onChange,
  name,
  id,
  mode = 'date',
  placeholder,
  disabled,
  min,
  max,
  clearable = true,
  className = '',
  ...aria
}: DatePickerProps) {
  // Khi dung khong dieu khien (chi co name), tu giu gia tri
  const [inner, setInner] = useState(value ?? '');
  const current = onChange ? (value ?? '') : inner;
  const selected = parse(current);
  const today = todayParts();
  const [view, setView] = useState<'days' | 'months'>(mode === 'month' ? 'months' : 'days');
  const [cursor, setCursor] = useState(() => ({ y: selected?.y ?? today.y, m: selected?.m ?? today.m }));

  function set(v: string): void {
    if (onChange) onChange(v);
    else setInner(v);
  }

  const outOfRange = (v: string): boolean => Boolean((min && v < min.slice(0, v.length)) || (max && v > max.slice(0, v.length)));

  const days = useMemo(() => {
    const first = new Date(Date.UTC(cursor.y, cursor.m, 1));
    const offset = (first.getUTCDay() + 6) % 7; // thu Hai = 0
    const start = new Date(Date.UTC(cursor.y, cursor.m, 1 - offset));
    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(start.getTime() + i * 86400000);
      return { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate() };
    });
  }, [cursor]);

  const placeholderText = placeholder ?? (mode === 'month' ? 'mm/yyyy' : 'dd/mm/yyyy');

  return (
    <Popover className={`relative ${className}`}>
      {name && <input type="hidden" name={name} value={current} />}
      <PopoverButton
        id={id}
        disabled={disabled}
        aria-invalid={aria['aria-invalid']}
        onClick={() => {
          // Mo lai tai thang dang chon
          setCursor({ y: selected?.y ?? today.y, m: selected?.m ?? today.m });
          setView(mode === 'month' ? 'months' : 'days');
        }}
        className="input group flex items-center gap-2 pr-2 text-left data-open:border-brand-500 data-open:ring-2 data-open:ring-brand-100"
      >
        <span className="text-slate-400 group-data-open:text-brand-600">
          <CalendarIcon />
        </span>
        <span className={`flex-1 truncate tabular-nums ${current ? 'text-slate-800' : 'text-slate-400'}`}>{current ? display(current, mode) : placeholderText}</span>
        {clearable && current && !disabled && (
          <span
            role="button"
            tabIndex={-1}
            aria-label="Xóa ngày"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              set('');
            }}
            className="flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            ✕
          </span>
        )}
      </PopoverButton>

      <PopoverPanel
        anchor="bottom start"
        transition
        className="z-[60] w-[300px] rounded-xl border border-slate-200 bg-white p-3 shadow-xl [--anchor-gap:6px] focus:outline-none data-closed:-translate-y-1 data-closed:opacity-0 transition duration-100 ease-out"
      >
        {({ close }) => (
          <div>
            {/* Tieu de */}
            <div className="mb-2 flex items-center justify-between">
              <button
                type="button"
                className={NAV_BTN}
                aria-label={view === 'days' ? 'Tháng trước' : 'Năm trước'}
                onClick={() => setCursor((c) => (view === 'days' ? (c.m === 0 ? { y: c.y - 1, m: 11 } : { y: c.y, m: c.m - 1 }) : { y: c.y - 1, m: c.m }))}
              >
                <Chevron dir="left" />
              </button>
              <button
                type="button"
                onClick={() => setView((v) => (v === 'days' ? 'months' : mode === 'month' ? 'months' : 'days'))}
                className="rounded-lg px-2.5 py-1 text-sm font-semibold text-slate-800 hover:bg-slate-100"
                title={view === 'days' ? 'Chọn tháng / năm' : undefined}
              >
                {view === 'days' ? `${MONTHS[cursor.m]}, ${cursor.y}` : `Năm ${cursor.y}`}
              </button>
              <button
                type="button"
                className={NAV_BTN}
                aria-label={view === 'days' ? 'Tháng sau' : 'Năm sau'}
                onClick={() => setCursor((c) => (view === 'days' ? (c.m === 11 ? { y: c.y + 1, m: 0 } : { y: c.y, m: c.m + 1 }) : { y: c.y + 1, m: c.m }))}
              >
                <Chevron dir="right" />
              </button>
            </div>

            {view === 'days' ? (
              <>
                <div className="grid grid-cols-7 text-center text-[11px] font-medium text-slate-400">
                  {WEEKDAYS.map((w, i) => (
                    <span key={w} className={`py-1 ${i >= 5 ? 'text-red-400' : ''}`}>
                      {w}
                    </span>
                  ))}
                </div>
                <div className="grid grid-cols-7 gap-0.5">
                  {days.map((d) => {
                    const v = iso(d.y, d.m, d.d);
                    const inMonth = d.m === cursor.m;
                    const isSel = selected && v === iso(selected.y, selected.m, selected.d);
                    const isToday = d.y === today.y && d.m === today.m && d.d === today.d;
                    const blocked = outOfRange(v);
                    return (
                      <button
                        key={v}
                        type="button"
                        disabled={blocked}
                        onClick={() => {
                          set(v);
                          close();
                        }}
                        aria-pressed={Boolean(isSel)}
                        aria-label={`${pad(d.d)}/${pad(d.m + 1)}/${d.y}`}
                        className={`relative flex h-9 items-center justify-center rounded-lg text-sm tabular-nums transition disabled:cursor-not-allowed disabled:opacity-30 ${
                          isSel
                            ? 'bg-brand-600 font-semibold text-white shadow-sm'
                            : isToday
                              ? 'font-semibold text-brand-700 ring-1 ring-brand-500 ring-inset hover:bg-brand-50'
                              : inMonth
                                ? 'text-slate-700 hover:bg-slate-100'
                                : 'text-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        {d.d}
                      </button>
                    );
                  })}
                </div>
              </>
            ) : (
              <div className="grid grid-cols-3 gap-1.5 py-1">
                {MONTHS.map((label, m) => {
                  const isSel = selected && selected.y === cursor.y && selected.m === m;
                  const isNow = today.y === cursor.y && today.m === m;
                  const v = `${cursor.y}-${pad(m + 1)}`;
                  return (
                    <button
                      key={label}
                      type="button"
                      disabled={mode === 'month' && outOfRange(v)}
                      onClick={() => {
                        if (mode === 'month') {
                          set(v);
                          close();
                        } else {
                          setCursor({ y: cursor.y, m });
                          setView('days');
                        }
                      }}
                      className={`rounded-lg py-2.5 text-sm transition disabled:opacity-30 ${
                        isSel ? 'bg-brand-600 font-semibold text-white' : isNow ? 'font-semibold text-brand-700 ring-1 ring-brand-500 ring-inset' : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Chan */}
            <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-2">
              {clearable ? (
                <button
                  type="button"
                  onClick={() => {
                    set('');
                    close();
                  }}
                  className="rounded-md px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                >
                  Xóa
                </button>
              ) : (
                <span />
              )}
              <button
                type="button"
                onClick={() => {
                  const v = mode === 'month' ? `${today.y}-${pad(today.m + 1)}` : iso(today.y, today.m, today.d);
                  if (!outOfRange(v)) {
                    set(v);
                    close();
                  } else setCursor({ y: today.y, m: today.m });
                }}
                className="rounded-md px-2 py-1 text-xs font-semibold text-brand-700 hover:bg-brand-50"
              >
                {mode === 'month' ? 'Tháng này' : 'Hôm nay'}
              </button>
            </div>
          </div>
        )}
      </PopoverPanel>
    </Popover>
  );
}
