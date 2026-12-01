import 'server-only';
import { notFound, redirect } from 'next/navigation';
import { ForbiddenError, NotFoundError } from './errors';

/** Kieu searchParams cua page trong Next.js 16 */
export type PageSearchParams = Promise<Record<string, string | undefined>>;

/** Kieu params cua page dong */
export type PageParams<P extends Record<string, string> = { id: string }> = Promise<P>;

/**
 * Chay ham lay du lieu cho trang chi tiet:
 * - NotFoundError  -> trang 404
 * - ForbiddenError -> chuyen toi /forbidden (vd nhan vien mo ban ghi cua nguoi khac)
 */
export async function findOr404<T>(promise: Promise<T>): Promise<T> {
  try {
    return await promise;
  } catch (err) {
    if (err instanceof NotFoundError) notFound();
    if (err instanceof ForbiddenError) redirect('/forbidden');
    throw err;
  }
}

/** Doc so nguyen duong tu searchParams */
export function spNumber(value: string | undefined, fallback?: number): number | undefined {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}
