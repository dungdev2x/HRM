'use client';

import { useT } from '@/components/providers/UiPrefsProvider';
import { PAGE_SIZE_OPTIONS } from '@/lib/page-size';

export interface PagerBarProps {
  page: number;
  pageSize: number;
  total: number;
  onPage: (page: number) => void;
  onPageSize: (size: number) => void;
}

/** Danh sach so trang rut gon: 1 … 4 5 6 … 12 */
function pageItems(page: number, totalPages: number): (number | 'gap')[] {
  if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i + 1);
  const set = new Set([1, totalPages, page - 1, page, page + 1]);
  if (page <= 3) [2, 3, 4].forEach((p) => set.add(p));
  if (page >= totalPages - 2) [totalPages - 3, totalPages - 2, totalPages - 1].forEach((p) => set.add(p));
  const sorted = [...set].filter((p) => p >= 1 && p <= totalPages).sort((a, b) => a - b);
  const out: (number | 'gap')[] = [];
  sorted.forEach((p, i) => {
    if (i > 0 && p - sorted[i - 1] > 1) out.push('gap');
    out.push(p);
  });
  return out;
}

const btn =
  'inline-flex h-8 min-w-8 items-center justify-center rounded-md px-2 text-sm font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 disabled:pointer-events-none disabled:opacity-40';

function Chevron({ dir }: { dir: 'left' | 'right' }) {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" className="h-4 w-4" aria-hidden="true">
      {dir === 'left' ? (
        <path fillRule="evenodd" d="M12.79 5.23a.75.75 0 0 1-.02 1.06L8.832 10l3.938 3.71a.75.75 0 1 1-1.04 1.08l-4.5-4.25a.75.75 0 0 1 0-1.08l4.5-4.25a.75.75 0 0 1 1.06.02Z" clipRule="evenodd" />
      ) : (
        <path fillRule="evenodd" d="M7.21 14.77a.75.75 0 0 1 .02-1.06L11.168 10 7.23 6.29a.75.75 0 1 1 1.04-1.08l4.5 4.25a.75.75 0 0 1 0 1.08l-4.5 4.25a.75.75 0 0 1-1.06-.02Z" clipRule="evenodd" />
      )}
    </svg>
  );
}

/** Thanh phan trang dung chung: chon so dong / trang (5-100), khoang ban ghi, so trang */
export function PagerBar({ page, pageSize, total, onPage, onPageSize }: PagerBarProps) {
  const t = useT();
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const current = Math.min(Math.max(1, page), totalPages);
  const from = total === 0 ? 0 : (current - 1) * pageSize + 1;
  const to = Math.min(total, current * pageSize);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-5 py-3 text-sm text-slate-500">
      <div className="flex items-center gap-3">
        <label className="flex items-center gap-2">
          <span>{t('pagination.per_page')}</span>
          <select
            value={pageSize}
            onChange={(e) => onPageSize(Number(e.target.value))}
            className="h-8 rounded-md border border-slate-300 bg-white py-0 pr-7 pl-2 text-sm text-slate-700 focus:border-brand-500 focus:ring-brand-500"
          >
            {PAGE_SIZE_OPTIONS.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
          <span className="hidden sm:inline">{t('pagination.rows')}</span>
        </label>
        <span className="hidden text-slate-400 md:inline" aria-hidden="true">
          ·
        </span>
        <span className="tabular-nums">{t('pagination.range', { from, to, total })}</span>
      </div>
      {totalPages > 1 && (
        <nav className="flex items-center gap-1" aria-label="Phân trang">
          <button type="button" className={btn} disabled={current <= 1} onClick={() => onPage(current - 1)} aria-label={t('pagination.prev')}>
            <Chevron dir="left" />
          </button>
          {pageItems(current, totalPages).map((p, i) =>
            p === 'gap' ? (
              <span key={`g${i}`} className="px-1 text-slate-400">
                …
              </span>
            ) : (
              <button
                key={p}
                type="button"
                onClick={() => onPage(p)}
                aria-current={p === current ? 'page' : undefined}
                className={p === current ? `${btn} bg-brand-600 text-white hover:bg-brand-600 hover:text-white` : btn}
              >
                {p}
              </button>
            ),
          )}
          <button type="button" className={btn} disabled={current >= totalPages} onClick={() => onPage(current + 1)} aria-label={t('pagination.next')}>
            <Chevron dir="right" />
          </button>
        </nav>
      )}
    </div>
  );
}
