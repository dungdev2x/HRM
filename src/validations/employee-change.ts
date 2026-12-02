import { z } from 'zod';
import { optionalDate, optionalId, optionalMoney, optionalString, requiredDate } from '@/lib/validation';
import { EMPLOYMENT_TYPES } from '@/types/common';
import { EMPLOYEE_STATUSES } from '@/types/employee';
import { EMPLOYEE_CHANGE_TYPES, FIELDS_BY_CHANGE_TYPE, TRACKED_FIELD_LABELS, type TrackedField } from '@/types/employee-change';

/** Gia tri moi cho tung truong duoc theo doi (chi gui truong lien quan den loai quyet dinh) */
const valuesSchema = z
  .object({
    department_id: optionalId(),
    position_id: optionalId(),
    manager_id: optionalId(),
    base_salary: z.coerce.number({ error: 'Lương cơ bản phải là số' }).positive('Lương cơ bản phải lớn hơn 0'),
    insurance_salary: optionalMoney(),
    employment_type: z.enum(EMPLOYMENT_TYPES, { error: 'Loại hình không hợp lệ' }),
    status: z.enum(EMPLOYEE_STATUSES, { error: 'Trạng thái không hợp lệ' }),
  })
  .partial()
  .strict();

export const employeeChangeSchema = z
  .object({
    change_type: z.enum(EMPLOYEE_CHANGE_TYPES, { error: 'Vui lòng chọn loại quyết định' }),
    decision_no: optionalString(50),
    decision_date: optionalDate(),
    effective_date: requiredDate('Ngày hiệu lực'),
    note: optionalString(500),
    attachment_url: optionalString(500),
    values: valuesSchema,
  })
  .superRefine((d, ctx) => {
    const allowed = FIELDS_BY_CHANGE_TYPE[d.change_type];
    const fields = Object.keys(d.values) as TrackedField[];
    if (fields.length === 0) {
      ctx.addIssue({ code: 'custom', message: 'Vui lòng nhập ít nhất một nội dung thay đổi', path: ['values'] });
    }
    for (const f of fields) {
      if (!allowed.includes(f)) {
        ctx.addIssue({ code: 'custom', message: `${TRACKED_FIELD_LABELS[f]} không thuộc loại quyết định đã chọn`, path: ['values', f] });
      }
    }
  });
export type EmployeeChangeInput = z.infer<typeof employeeChangeSchema>;

export const cancelEmployeeChangeSchema = z.object({
  cancel_reason: optionalString(255),
});
