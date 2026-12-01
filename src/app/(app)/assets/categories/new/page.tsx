import { Card } from '@/components/ui/Card';
import { EntityForm } from '@/components/ui/EntityForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { assetCategorySections } from '../../form-config';

export const metadata = { title: 'Thêm loại tài sản' };

export default async function NewAssetCategoryPage() {
  await requirePageAccess('assets', 'manage');
  return (
    <>
      <PageHeader title="Thêm loại tài sản" breadcrumbs={[{ label: 'Loại tài sản', href: '/assets/categories' }, { label: 'Thêm mới' }]} />
      <Card>
        <EntityForm
          sections={assetCategorySections()}
          endpoint="/api/asset-categories"
          method="POST"
          redirectTo="/assets/categories"
          cancelHref="/assets/categories"
        />
      </Card>
    </>
  );
}
