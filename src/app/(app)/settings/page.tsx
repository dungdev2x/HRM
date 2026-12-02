import { Card } from '@/components/ui/Card';
import { EntityForm, type FormFieldConfig } from '@/components/ui/EntityForm';
import { DescriptionList } from '@/components/ui/misc';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { can } from '@/lib/permissions';
import { getSettingsGrouped } from '@/services/settings.service';
import type { SystemSetting } from '@/types';
import { SETTING_GROUP_LABELS } from '@/types/payroll';

export const metadata = { title: 'Cấu hình hệ thống' };

function toField(s: SystemSetting): FormFieldConfig {
  const base = { name: s.setting_key, label: s.label, helpText: s.description ?? undefined };
  switch (s.value_type) {
    case 'number':
      return { ...base, type: 'number', required: true };
    case 'boolean':
      return { ...base, type: 'checkbox' };
    case 'json':
      return { ...base, type: 'textarea', rows: 6, colSpan: 2, required: true };
    default:
      return { ...base, type: 'text' };
  }
}

function toInitial(list: SystemSetting[]): Record<string, unknown> {
  const values: Record<string, unknown> = {};
  for (const s of list) {
    if (s.value_type === 'boolean') values[s.setting_key] = s.setting_value === '1' || s.setting_value === 'true';
    else if (s.value_type === 'json') {
      try {
        values[s.setting_key] = JSON.stringify(JSON.parse(s.setting_value), null, 2);
      } catch {
        values[s.setting_key] = s.setting_value;
      }
    } else values[s.setting_key] = s.setting_value;
  }
  return values;
}

/** Nhom cau hinh co trang quan ly rieng, khong hien o day */
const HIDDEN_GROUPS = new Set(['appearance']);

export default async function SettingsPage() {
  const user = await requirePageAccess('settings');
  const canManage = can(user.role, 'settings', 'manage');
  const grouped = await getSettingsGrouped();

  return (
    <>
      <PageHeader
        title="Cấu hình hệ thống"
        description="Thông tin công ty, tham số chấm công, bảo hiểm, thuế TNCN và tài chính"
      />
      <div className="space-y-6">
        {Object.entries(grouped)
          // Giao dien (mau thuong hieu, logo, che do sang / toi) co trang cau hinh rieng: Hệ thống > Giao diện
          .filter(([group]) => !HIDDEN_GROUPS.has(group))
          .map(([group, list]) => (
          <Card key={group} title={SETTING_GROUP_LABELS[group] ?? group}>
            {canManage ? (
              <EntityForm
                sections={[{ fields: list.map(toField) }]}
                initialValues={toInitial(list)}
                endpoint="/api/settings"
                method="PUT"
                submitLabel="Lưu cấu hình"
                successMessage="Đã lưu cấu hình"
              />
            ) : (
              <DescriptionList
                items={list.map((s) => ({
                  label: s.label,
                  value: <span className={s.value_type === 'json' ? 'font-mono text-xs' : ''}>{s.setting_value}</span>,
                  full: s.value_type === 'json',
                }))}
              />
            )}
          </Card>
        ))}
      </div>
    </>
  );
}
