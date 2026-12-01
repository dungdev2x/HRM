import 'server-only';
import type { NextRequest } from 'next/server';
import { AppError, ForbiddenError } from '@/lib/errors';
import { canImportType } from '@/services/import.service';
import type { SessionUser } from '@/types';
import { IMPORT_TYPES, type ImportType } from '@/types/report';

export function resolveImportType(raw: string, user: SessionUser): ImportType {
  if (!(IMPORT_TYPES as readonly string[]).includes(raw)) throw new AppError('Loại dữ liệu nhập không hợp lệ', 404);
  const type = raw as ImportType;
  if (!canImportType(user, type)) throw new ForbiddenError('Bạn không có quyền nhập loại dữ liệu này');
  return type;
}

const MAX_FILE_BYTES = 10 * 1024 * 1024;

/** Doc file .xlsx tu form multipart (truong "file") */
export async function readUploadedWorkbook(req: NextRequest): Promise<{ name: string; buffer: ArrayBuffer }> {
  const form = await req.formData();
  const file = form.get('file');
  if (!(file instanceof File)) throw new AppError('Vui lòng chọn file Excel', 400);
  if (!file.name.toLowerCase().endsWith('.xlsx')) throw new AppError('Chỉ hỗ trợ file .xlsx (Excel 2007 trở lên)', 400);
  if (file.size > MAX_FILE_BYTES) throw new AppError('File vượt quá 10MB', 400);
  return { name: file.name, buffer: await file.arrayBuffer() };
}
