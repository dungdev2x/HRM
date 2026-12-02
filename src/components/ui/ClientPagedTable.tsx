'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { DEFAULT_PAGE_SIZE, PAGE_SIZE_OPTIONS, PAGE_SIZE_STORAGE_KEY } from '@/lib/page-size';
import { PagerBar } from './PagerBar';

/** Chi hien thanh phan trang khi so dong vuot muc nho nhat (5) */
const MIN_ROWS_FOR_PAGER = PAGE_SIZE_OPTIONS[0];

/**
 * Bang phan trang phia trinh duyet: nhan cac dong <tr> da render san (tu Server Component),
 * chi hien cac dong cua trang hien tai. So dong / trang luu trong localStorage, dung chung moi bang.
 */
export function ClientPagedTable({ head, rows, empty, footer }: { head: ReactNode; rows: ReactNode[]; empty: ReactNode; footer?: ReactNode }) {
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [page, setPage] = useState(1);

  useEffect(() => {
    const saved = Number(localStorage.getItem(PAGE_SIZE_STORAGE_KEY));
    if ((PAGE_SIZE_OPTIONS as readonly number[]).includes(saved)) setPageSize(saved);
  }, []);

  // Du lieu thay doi (loc, xoa dong): giu trang trong pham vi hop le
  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const current = Math.min(page, totalPages);
  const visible = rows.length > MIN_ROWS_FOR_PAGER ? rows.slice((current - 1) * pageSize, current * pageSize) : rows;

  function changeSize(n: number): void {
    setPageSize(n);
    setPage(1);
    localStorage.setItem(PAGE_SIZE_STORAGE_KEY, String(n));
  }

  return (
    <>
      <div className="overflow-x-auto" data-tour="data-table">
        <table className="table-base">
          {head}
          <tbody className="divide-y divide-slate-100 bg-white">{rows.length === 0 ? empty : visible}</tbody>
          {footer && <tfoot className="bg-slate-50 font-medium">{footer}</tfoot>}
        </table>
      </div>
      {rows.length > MIN_ROWS_FOR_PAGER && <PagerBar page={current} pageSize={pageSize} total={rows.length} onPage={setPage} onPageSize={changeSize} />}
    </>
  );
}
