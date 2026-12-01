import { z } from 'zod';

/**
 * Do dai / do phuc tap mat khau moi duoc kiem tra o service theo cau hinh
 * (security.password_min_length, security.password_require_complexity) - xem security.service.assertPasswordPolicy.
 */

export const loginSchema = z.object({
  email: z.email('Email không hợp lệ').transform((v) => v.toLowerCase()),
  password: z.string().min(1, 'Vui lòng nhập mật khẩu'),
});
export type LoginSchemaInput = z.infer<typeof loginSchema>;

export const changePasswordSchema = z
  .object({
    current_password: z.string().min(1, 'Vui lòng nhập mật khẩu hiện tại'),
    new_password: z.string().min(1, 'Vui lòng nhập mật khẩu mới').max(128, 'Mật khẩu tối đa 128 ký tự'),
    confirm_password: z.string(),
  })
  .refine((d) => d.new_password === d.confirm_password, {
    message: 'Mật khẩu xác nhận không khớp',
    path: ['confirm_password'],
  });
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

export const forgotPasswordSchema = z.object({
  email: z.email('Email không hợp lệ').transform((v) => v.toLowerCase()),
});
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z
  .object({
    token: z.string().min(1, 'Thiếu mã đặt lại'),
    new_password: z.string().min(1, 'Vui lòng nhập mật khẩu mới').max(128, 'Mật khẩu tối đa 128 ký tự'),
    confirm_password: z.string(),
  })
  .refine((d) => d.new_password === d.confirm_password, {
    message: 'Mật khẩu xác nhận không khớp',
    path: ['confirm_password'],
  });
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

/** Ma 6 so hoac ma khoi phuc xxxx-xxxx */
export const twoFactorCodeSchema = z.object({
  code: z
    .string({ error: 'Vui lòng nhập mã xác thực' })
    .trim()
    .min(6, 'Mã xác thực không hợp lệ')
    .max(20, 'Mã xác thực không hợp lệ'),
});
export type TwoFactorCodeInput = z.infer<typeof twoFactorCodeSchema>;

export const disableTwoFactorSchema = z.object({
  password: z.string().min(1, 'Vui lòng nhập mật khẩu'),
  code: z.string().trim().min(6, 'Vui lòng nhập mã xác thực').max(20, 'Mã xác thực không hợp lệ'),
});
export type DisableTwoFactorInput = z.infer<typeof disableTwoFactorSchema>;

export const notificationSettingsSchema = z.object({
  email_enabled: z.coerce.boolean(),
});
export type NotificationSettingsInput = z.infer<typeof notificationSettingsSchema>;
