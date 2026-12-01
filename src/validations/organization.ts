import { z } from 'zod';
import { bool, optionalEmail, optionalId, optionalMoney, optionalString, requiredString } from '@/lib/validation';

export const departmentSchema = z.object({
  code: requiredString('Mã phòng ban', 30).transform((v) => v.toUpperCase()),
  name: requiredString('Tên phòng ban', 150),
  parent_id: optionalId(),
  manager_id: optionalId(),
  phone: optionalString(30),
  email: optionalEmail(),
  location: optionalString(255),
  description: optionalString(2000),
  is_active: bool(),
});
export type DepartmentInput = z.infer<typeof departmentSchema>;

export const positionSchema = z
  .object({
    code: requiredString('Mã chức vụ', 30).transform((v) => v.toUpperCase()),
    name: requiredString('Tên chức vụ', 150),
    department_id: optionalId(),
    level: z.coerce.number().int().min(1).max(6).default(1),
    min_salary: optionalMoney(),
    max_salary: optionalMoney(),
    description: optionalString(2000),
    is_active: bool(),
  })
  .refine((d) => d.min_salary === null || d.max_salary === null || d.min_salary <= d.max_salary, {
    message: 'Lương tối thiểu phải nhỏ hơn hoặc bằng lương tối đa',
    path: ['max_salary'],
  });
export type PositionInput = z.infer<typeof positionSchema>;
