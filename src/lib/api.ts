import 'server-only';
import { NextResponse, type NextRequest } from 'next/server';
import { ZodError, type ZodType } from 'zod';
import type { ApiFailure, ApiSuccess, ListQuery, SessionUser } from '@/types';
import { getCurrentUser } from './auth';
import {
  AppError,
  ForbiddenError,
  isDuplicateKeyError,
  isForeignKeyError,
  UnauthorizedError,
} from './errors';
import { can, type Action, type Module } from './permissions';

/** Ngu canh route dong cua Next.js 16 (params la Promise) */
export interface RouteContext<P extends Record<string, string> = Record<string, string>> {
  params: Promise<P>;
}

/** Tham so truyen vao handler da duoc xac thuc */
export interface AuthedContext<P extends Record<string, string>> {
  req: NextRequest;
  params: P;
  user: SessionUser;
}

export interface AuthOptions {
  /** Module + hanh dong can quyen; bo trong = chi can dang nhap */
  module?: Module;
  action?: Action;
}

export function ok<T>(data: T, message?: string, status = 200): NextResponse<ApiSuccess<T>> {
  return NextResponse.json({ success: true, data, message }, { status });
}

export function created<T>(data: T, message = 'Tạo mới thành công'): NextResponse<ApiSuccess<T>> {
  return ok(data, message, 201);
}

export function fail(error: string, status = 400, details?: Record<string, string[]>): NextResponse<ApiFailure> {
  return NextResponse.json({ success: false, error, details }, { status });
}

/** Chuyen loi bat ky thanh phan hoi JSON thong nhat */
export function handleError(err: unknown): NextResponse<ApiFailure> {
  if (err instanceof ZodError) {
    const details: Record<string, string[]> = {};
    for (const issue of err.issues) {
      const key = issue.path.join('.') || '_';
      (details[key] ??= []).push(issue.message);
    }
    return fail('Dữ liệu không hợp lệ', 422, details);
  }
  if (err instanceof AppError) return fail(err.message, err.status, err.details);
  if (isDuplicateKeyError(err)) return fail('Dữ liệu bị trùng (mã hoặc giá trị duy nhất đã tồn tại)', 409);
  if (isForeignKeyError(err)) return fail('Không thể thực hiện vì dữ liệu đang được tham chiếu', 409);
  console.error('[API ERROR]', err);
  return fail('Lỗi máy chủ, vui lòng thử lại sau', 500);
}

/**
 * Boc route handler: xac thuc, kiem tra quyen, bat loi.
 *
 *   export const GET = withAuth(async ({ req, params, user }) => ok(...), { module: 'employees' });
 */
export function withAuth<P extends Record<string, string> = Record<string, string>>(
  handler: (ctx: AuthedContext<P>) => Promise<Response>,
  options: AuthOptions = {},
): (req: NextRequest, ctx: RouteContext<P>) => Promise<Response> {
  return async (req, ctx) => {
    try {
      const user = await getCurrentUser();
      if (!user) throw new UnauthorizedError();
      if (options.module && !can(user.role, options.module, options.action ?? 'view')) {
        throw new ForbiddenError();
      }
      const params = (ctx?.params ? await ctx.params : {}) as P;
      return await handler({ req, params, user });
    } catch (err) {
      return handleError(err);
    }
  };
}

/** Doc va validate JSON body */
export async function parseBody<T>(req: NextRequest, schema: ZodType<T>): Promise<T> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    throw new AppError('Body JSON không hợp lệ', 400);
  }
  return schema.parse(body);
}

/** Doc tham so phan trang/tim kiem tu query string */
export function parseListQuery(req: NextRequest): ListQuery {
  const sp = req.nextUrl.searchParams;
  return {
    page: Math.max(1, Number(sp.get('page') ?? 1) || 1),
    pageSize: Math.min(200, Math.max(1, Number(sp.get('pageSize') ?? 20) || 20)),
    search: sp.get('search') ?? undefined,
    sort: sp.get('sort') ?? undefined,
    order: sp.get('order') === 'asc' ? 'asc' : 'desc',
  };
}

/** Doc id so nguyen tu params */
export function parseId(value: string | undefined): number {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) throw new AppError('ID không hợp lệ', 400);
  return id;
}

/** Lay dia chi IP client */
export function getClientIp(req: NextRequest): string | null {
  return req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? req.headers.get('x-real-ip') ?? null;
}
