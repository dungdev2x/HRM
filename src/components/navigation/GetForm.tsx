'use client';

import { useRouter } from 'next/navigation';
import { useTransition, type FormEvent, type ReactNode } from 'react';

export interface GetFormProps {
  /** Duong dan trang nhan tham so (vd /employees) */
  action: string;
  className?: string;
  children: ReactNode;
  'data-tour'?: string;
}

/**
 * Form GET dieu huong phia client (khong tai lai ca trang): gom cac truong thanh query string
 * roi router.push. Truong rong bi bo qua de URL gon. Van la form GET binh thuong khi chua co JS.
 */
export function GetForm({ action, className, children, ...rest }: GetFormProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function onSubmit(e: FormEvent<HTMLFormElement>): void {
    e.preventDefault();
    const params = new URLSearchParams();
    for (const [key, value] of new FormData(e.currentTarget)) {
      if (typeof value === 'string' && value.trim() !== '') params.append(key, value.trim());
    }
    const qs = params.toString();
    startTransition(() => router.push(qs ? `${action}?${qs}` : action));
  }

  return (
    <form method="get" action={action} onSubmit={onSubmit} aria-busy={pending} data-pending={pending ? '' : undefined} className={className} data-tour={rest['data-tour']}>
      {children}
    </form>
  );
}
