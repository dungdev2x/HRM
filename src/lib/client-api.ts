import type { ApiResponse } from '@/types';

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

/** Goi API tu client, luon tra ve ApiResponse (khong nem loi) */
export async function apiRequest<T>(url: string, method: HttpMethod = 'GET', body?: unknown): Promise<ApiResponse<T>> {
  try {
    const res = await fetch(url, {
      method,
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const json = (await res.json().catch(() => null)) as ApiResponse<T> | null;
    if (!json) return { success: false, error: `Lỗi ${res.status}` };
    return json;
  } catch {
    return { success: false, error: 'Không kết nối được máy chủ' };
  }
}
