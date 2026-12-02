import { parsePageSize } from '@/lib/page-size';
import { UrlPager } from './UrlPager';

export interface PaginationProps {
  page: number;
  totalPages: number;
  total: number;
  /** Duong dan goc, vd '/employees' */
  basePath: string;
  /** Query string hien tai (de giu bo loc); so dong / trang doc tu ?per_page= */
  searchParams: Record<string, string | string[] | undefined>;
}

/**
 * Phan trang theo URL (?page=&per_page=) cho cac danh sach phan trang o server.
 * Giu nguyen bo loc hien tai; doi so dong / trang thi quay ve trang 1.
 */
export function Pagination({ page, total, basePath, searchParams }: PaginationProps) {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(searchParams)) {
    if (k === 'page' || k === 'per_page' || v === undefined) continue;
    if (Array.isArray(v)) v.forEach((x) => sp.append(k, x));
    else sp.set(k, v);
  }
  if (total === 0) return null;
  return <UrlPager page={page} pageSize={parsePageSize(searchParams.per_page)} total={total} basePath={basePath} query={sp.toString()} />;
}
