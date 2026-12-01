import { Card } from '@/components/ui/Card';
import { EntityForm } from '@/components/ui/EntityForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { findOr404, type PageParams } from '@/lib/page';
import { getAssetCategory } from '@/services/asset.service';
import { assetCategorySections } from '../../../form-config';

export const metadata = { title: 'Sửa loại tài sản' };

export default async function EditAssetCategoryPage({ params }: { params: PageParams }) {
  await requirePageAccess('assets', 'manage');
  const { id } = await params;
  const category = await findOr404(getAssetCategory(Number(id)));
  return (
    <>
      <PageHeader title={`Sửa loại: ${category.name}`} breadcrumbs={[{ label: 'Loại tài sản', href: '/assets/categories' }, { label: category.name }]} />
      <Card>
        <EntityForm
          sections={assetCategorySections()}
          initialValues={category as unknown as Record<string, unknown>}
          endpoint={`/api/asset-categories/${id}`}
          method="PUT"
          redirectTo="/assets/categories"
          cancelHref="/assets/categories"
        />
      </Card>
    </>
  );
}
