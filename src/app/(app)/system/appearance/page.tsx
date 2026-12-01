import { PageHeader } from '@/components/ui/PageHeader';
import { getT } from '@/i18n/server';
import { requirePageAccess } from '@/lib/auth';
import { can } from '@/lib/permissions';
import { getAppearance } from '@/services/appearance.service';
import { AppearanceForm } from './AppearanceForm';

export const metadata = { title: 'Giao diện' };

export default async function AppearancePage() {
  const user = await requirePageAccess('system');
  const [settings, t] = await Promise.all([getAppearance(), getT()]);
  return (
    <>
      <PageHeader title={t('appearance.title')} description={t('appearance.description')} />
      <AppearanceForm initial={settings} canManage={can(user.role, 'system', 'manage')} />
    </>
  );
}
