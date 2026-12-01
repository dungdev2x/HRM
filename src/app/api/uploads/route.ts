import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { created, withAuth } from '@/lib/api';
import { AppError } from '@/lib/errors';

const MAX_SIZE = 10 * 1024 * 1024; // 10MB
const ALLOWED_EXT = ['.pdf', '.doc', '.docx', '.xls', '.xlsx', '.png', '.jpg', '.jpeg', '.webp', '.zip'];

export interface UploadResult {
  url: string;
  name: string;
  size: number;
}

/** POST /api/uploads (multipart/form-data, field "file") -> luu vao public/uploads/YYYY/MM */
export const POST = withAuth(async ({ req }) => {
  const form = await req.formData();
  const file = form.get('file');
  if (!(file instanceof File)) throw new AppError('Không có file được gửi lên', 400);
  if (file.size > MAX_SIZE) throw new AppError('File vượt quá 10MB', 400);
  const ext = path.extname(file.name).toLowerCase();
  if (!ALLOWED_EXT.includes(ext)) throw new AppError(`Định dạng ${ext || '(không rõ)'} không được hỗ trợ`, 400);

  const now = new Date();
  const sub = path.join(String(now.getFullYear()), String(now.getMonth() + 1).padStart(2, '0'));
  const dir = path.join(process.cwd(), 'public', 'uploads', sub);
  await mkdir(dir, { recursive: true });
  const filename = `${randomUUID()}${ext}`;
  await writeFile(path.join(dir, filename), Buffer.from(await file.arrayBuffer()));

  const result: UploadResult = { url: `/uploads/${sub.replace(/\\/g, '/')}/${filename}`, name: file.name, size: file.size };
  return created(result, 'Tải file thành công');
});
