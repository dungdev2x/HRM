import { z } from 'zod';
import { isValidPermission } from '@/lib/permissions';
import { optionalId, optionalString, requiredString } from '@/lib/validation';

/** Danh sach quyen dang 'module:action' (loai trung, kiem tra hop le) */
const permissionList = z
  .array(z.string())
  .max(500)
  .refine(
    (list) =>
      list.every((key) => {
        const [module, action] = key.split(':');
        return !!module && !!action && isValidPermission(module, action);
      }),
    'Có quyền không hợp lệ',
  )
  .transform((list) => Array.from(new Set(list)));

export const createRoleSchema = z.object({
  code: requiredString('Mã vai trò', 50)
    .transform((v) => v.toLowerCase())
    .refine((v) => /^[a-z][a-z0-9_]*$/.test(v), 'Mã chỉ gồm chữ thường không dấu, số, dấu gạch dưới và bắt đầu bằng chữ'),
  name: requiredString('Tên vai trò', 100),
  description: optionalString(255),
  /** Sao chep quyen tu vai tro co san (tuy chon, bo qua neu co permissions) */
  copy_from_role_id: optionalId(),
  /** Danh sach quyen ban dau (tuy chon) */
  permissions: permissionList.optional(),
});
export type CreateRoleInput = z.infer<typeof createRoleSchema>;

export const updateRoleSchema = z.object({
  name: requiredString('Tên vai trò', 100),
  description: optionalString(255),
});
export type UpdateRoleInput = z.infer<typeof updateRoleSchema>;

/** Danh sach quyen dang 'module:action' */
export const rolePermissionsSchema = z.object({
  permissions: permissionList,
});
export type RolePermissionsInput = z.infer<typeof rolePermissionsSchema>;
