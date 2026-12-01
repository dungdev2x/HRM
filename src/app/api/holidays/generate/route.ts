import { ok, parseBody, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { generateFixedHolidays } from '@/services/holiday.service';
import { generateHolidaysSchema } from '@/validations/attendance';

/** POST /api/holidays/generate { year } - tao cac ngay le duong lich co dinh */
export const POST = withAuth(
  async ({ req, user }) => {
    const { year } = await parseBody(req, generateHolidaysSchema);
    const result = await generateFixedHolidays(year);
    await writeAudit({ user, action: 'generate', entity: 'holiday', description: `Tạo ngày lễ năm ${year}`, changes: { ...result }, req });
    return ok(result, `Đã tạo ${result.created} ngày lễ, bỏ qua ${result.skipped} ngày đã có`);
  },
  { module: 'holidays', action: 'manage' },
);
