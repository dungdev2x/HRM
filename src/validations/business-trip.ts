import { z } from 'zod';
import { money, optionalId, optionalString, requiredDate, requiredString } from '@/lib/validation';
import { TRANSPORTS } from '@/types/business-trip';
import { LEAVE_SESSIONS } from '@/types/leave';

export const businessTripSchema = z
  .object({
    /** Chi nguoi co quyen quan ly moi duoc tao thay nhan vien khac */
    employee_id: optionalId(),
    destination: requiredString('Nơi công tác', 255),
    purpose: requiredString('Mục đích công tác', 500),
    start_date: requiredDate('Từ ngày'),
    end_date: requiredDate('Đến ngày'),
    start_session: z.enum(LEAVE_SESSIONS).default('full'),
    end_session: z.enum(LEAVE_SESSIONS).default('full'),
    transport: z.enum(TRANSPORTS, { error: 'Phương tiện không hợp lệ' }).default('car'),
    estimated_cost: money('Chi phí dự kiến').default(0),
    advance_amount: money('Số tiền tạm ứng').default(0),
    accommodation: optionalString(255),
    note: optionalString(500),
  })
  .refine((d) => d.end_date >= d.start_date, { message: 'Đến ngày phải sau hoặc bằng Từ ngày', path: ['end_date'] })
  .refine((d) => d.advance_amount <= d.estimated_cost || d.estimated_cost === 0, {
    message: 'Số tiền tạm ứng không vượt quá chi phí dự kiến',
    path: ['advance_amount'],
  });
export type BusinessTripInput = z.infer<typeof businessTripSchema>;
