import { ok, parseBody, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { getSettingsGrouped, updateSettings } from '@/services/settings.service';
import { settingsUpdateSchema } from '@/validations/payroll';

/** GET /api/settings -> cau hinh gom theo nhom */
export const GET = withAuth(async () => ok(await getSettingsGrouped()), { module: 'settings' });

/** PUT /api/settings  body: { "payroll.personal_deduction": 15500000, ... } */
export const PUT = withAuth(
  async ({ req, user }) => {
    const input = await parseBody(req, settingsUpdateSchema);
    const changed = await updateSettings(input);
    await writeAudit({ user, action: 'update', entity: 'system_setting', description: changed.join(', '), changes: input, req });
    return ok({ changed }, 'Đã lưu cấu hình');
  },
  { module: 'settings', action: 'manage' },
);
