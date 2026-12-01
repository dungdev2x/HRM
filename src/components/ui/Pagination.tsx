import Link from 'next/link';
import { T } from '@/components/providers/UiPrefsProvider';

export interface PaginationProps {
  page: number;
  totalPages: number;
  total: number;
  /** Duong dan goc, vd '/employees' */
  basePath: string;
  /** Query string hien tai (de giu bo loc) */
  searchParams: Record<string, string | string[] | undefined>;
}

function buildHref(basePath: string, searchParams: PaginationProps['searchParams'], page: number): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(searchParams)) {
    if (k === 'page' || v === undefined) continue;
    if (Array.isArray(v)) v.forEach((x) => sp.append(k, x));
    else sp.set(k, v);
  }
  sp.set('page', String(page));
  return `${basePath}?${sp.toString()}`;
}

export function Pagination({ page, totalPages, total, basePath, searchParams }: PaginationProps) {
  const pages: number[] = [];
  const start = Math.max(1, page - 2);
  const end = Math.min(totalPages, page + 2);
  for (let i = start; i <= end; i++) pages.push(i);
  const linkCls = 'rounded-md border border-slate-300 px-2.5 py-1 text-sm hover:bg-slate-50';

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-5 py-3 text-sm text-slate-500">
      <span>
        <T k="pagination.summary" vars={{ total, page, pages: totalPages }} />
      </span>
      <div className="flex items-center gap-1">
        {page > 1 && (
          <Link className={linkCls} href={buildHref(basePath, searchParams, page - 1)}>
            ‹
          </Link>
        )}
        {pages.map((p) =>
          p === page ? (
            <span key={p} className="rounded-md bg-brand-600 px-2.5 py-1 text-sm text-white">
              {p}
            </span>
          ) : (
            <Link key={p} className={linkCls} href={buildHref(basePath, searchParams, p)}>
              {p}
            </Link>
          ),
        )}
        {page < totalPages && (
          <Link className={linkCls} href={buildHref(basePath, searchParams, page + 1)}>
            ›
          </Link>
        )}
      </div>
    </div>
  );
}
