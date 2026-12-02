'use client';

import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { DEFAULT_PAGE_SIZE } from '@/lib/page-size';
import { PagerBar } from './PagerBar';

/** Thanh phan trang dieu huong bang URL (khong tai lai trang) */
export function UrlPager({ page, pageSize, total, basePath, query }: { page: number; pageSize: number; total: number; basePath: string; query: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function go(nextPage: number, nextSize: number): void {
    const sp = new URLSearchParams(query);
    if (nextPage > 1) sp.set('page', String(nextPage));
    if (nextSize !== DEFAULT_PAGE_SIZE) sp.set('per_page', String(nextSize));
    const qs = sp.toString();
    startTransition(() => router.push(qs ? `${basePath}?${qs}` : basePath));
  }

  return (
    <div className={pending ? 'opacity-60 transition-opacity' : undefined}>
      <PagerBar page={page} pageSize={pageSize} total={total} onPage={(p) => go(p, pageSize)} onPageSize={(n) => go(1, n)} />
    </div>
  );
}
