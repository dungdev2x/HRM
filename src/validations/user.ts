import { z } from 'zod';
import { bool, optionalId, requiredString } from '@/lib/validation';

const baseUser = {
  email: z.email('Email không hợp lệ').transform((v) => v.toLowerCase()),
  full_name: requiredString('Họ tên', 150),
  /** Ma vai tro (roles.code); service kiem tra ton tai */
  role: requiredString('Vai trò', 50),
  employee_id: optionalId(),
  is_active: bool(),
};

export const createUserSchema = z.object({
  ...baseUser,
  /** Do dai / do phuc tap kiem tra o service theo chinh sach mat khau */
  password: z.string({ error: 'Vui lòng nhập mật khẩu' }).min(1, 'Vui lòng nhập mật khẩu').max(128, 'Mật khẩu tối đa 128 ký tự'),
});
export type CreateUserInput = z.infer<typeof createUserSchema>;

export const updateUserSchema = z.object({
  ...baseUser,
  /** De trong = giu nguyen mat khau */
  password: z
    .string()
    .nullish()
    .transform((v) => (v ? v : null))
    .refine((v) => v === null || v.length <= 128, 'Mật khẩu tối đa 128 ký tự'),
});
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
