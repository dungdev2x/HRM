import { Card } from '@/components/ui/Card';
import { EntityForm } from '@/components/ui/EntityForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { findOr404, type PageParams } from '@/lib/page';
import { assetCategoryOptions, getAsset } from '@/services/asset.service';
import { departmentOptions } from '@/services/lookup.service';
import { assetSections } from '../../form-config';

export const metadata = { title: 'Sửa tài sản' };

export default async function EditAssetPage({ params }: { params: PageParams }) {
  await requirePageAccess('assets', 'manage');
  const { id } = await params;
  const asset = await findOr404(getAsset(Number(id)));
  const [categories, departments] = await Promise.all([assetCategoryOptions(), departmentOptions(false)]);
  return (
    <>
      <PageHeader
        title={`Sửa tài sản: ${asset.name}`}
        breadcrumbs={[{ label: 'Tài sản', href: '/assets' }, { label: asset.asset_code, href: `/assets/${id}` }, { label: 'Sửa' }]}
      />
      <Card>
        <EntityForm
          sections={assetSections({ categories, departments, isAssigned: asset.status === 'assigned' })}
          initialValues={asset as unknown as Record<string, unknown>}
          extraValues={asset.status === 'assigned' ? { status: 'assigned' } : undefined}
          endpoint={`/api/assets/${id}`}
          method="PUT"
          redirectTo={`/assets/${id}`}
          cancelHref={`/assets/${id}`}
        />
      </Card>
    </>
  );
}
