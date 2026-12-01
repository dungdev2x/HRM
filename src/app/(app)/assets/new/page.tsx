import { Card } from '@/components/ui/Card';
import { EntityForm } from '@/components/ui/EntityForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { assetCategoryOptions } from '@/services/asset.service';
import { departmentOptions } from '@/services/lookup.service';
import { assetSections } from '../form-config';

export const metadata = { title: 'Thêm tài sản' };

export default async function NewAssetPage() {
  await requirePageAccess('assets', 'manage');
  const [categories, departments] = await Promise.all([assetCategoryOptions(), departmentOptions()]);
  return (
    <>
      <PageHeader title="Thêm tài sản" breadcrumbs={[{ label: 'Tài sản', href: '/assets' }, { label: 'Thêm mới' }]} />
      <Card>
        <EntityForm
          sections={assetSections({ categories, departments, isAssigned: false })}
          initialValues={{ status: 'available', asset_condition: 'new' }}
          endpoint="/api/assets"
          method="POST"
          redirectTo="/assets/:id"
          cancelHref="/assets"
        />
      </Card>
    </>
  );
}
