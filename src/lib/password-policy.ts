/**
 * Chinh sach mat khau (ham thuan, khong truy cap DB - dung duoc ca client, server va test).
 * Cau hinh lay tu system_settings: security.password_min_length, security.password_require_complexity.
 */

export interface PasswordPolicy {
  minLength: number;
  /** Bat buoc co chu hoa, chu thuong va chu so */
  requireComplexity: boolean;
}

export const DEFAULT_PASSWORD_POLICY: PasswordPolicy = { minLength: 8, requireComplexity: true };

/** Tra ve danh sach loi (rong = hop le) */
export function checkPasswordPolicy(password: string, policy: PasswordPolicy = DEFAULT_PASSWORD_POLICY): string[] {
  const errors: string[] = [];
  if (password.length < policy.minLength) errors.push(`Mật khẩu tối thiểu ${policy.minLength} ký tự`);
  if (password.length > 128) errors.push('Mật khẩu tối đa 128 ký tự');
  if (policy.requireComplexity) {
    if (!/[A-Z]/.test(password)) errors.push('Mật khẩu phải có ít nhất 1 chữ in hoa');
    if (!/[a-z]/.test(password)) errors.push('Mật khẩu phải có ít nhất 1 chữ thường');
    if (!/[0-9]/.test(password)) errors.push('Mật khẩu phải có ít nhất 1 chữ số');
  }
  return errors;
}

/** Mo ta chinh sach de hien thi duoi o nhap */
export function describePasswordPolicy(policy: PasswordPolicy = DEFAULT_PASSWORD_POLICY): string {
  return policy.requireComplexity
    ? `Tối thiểu ${policy.minLength} ký tự, gồm chữ in hoa, chữ thường và chữ số`
    : `Tối thiểu ${policy.minLength} ký tự`;
}
