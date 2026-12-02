import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { spNumber, type PageSearchParams } from '@/lib/page';
import { activeUserOptions, roleCodeOptions } from '@/services/approval-workflow.service';
import { getProcessTemplate } from '@/services/process.service';
import { toEditorData } from '../editor-data';
import { defaultProcessGraph, type ProcessGraph } from '@/lib/process-graph';
import { ProcessDesigner, type DesignerMeta } from '../ProcessDesigner';

export const metadata = { title: 'Thêm mẫu quy trình' };

export default async function NewProcessTemplatePage({ searchParams }: { searchParams: PageSearchParams }) {
  await requirePageAccess('processes', 'manage');
  const sp = await searchParams;
  const fromId = spNumber(sp.from);
  const [roles, users, source] = await Promise.all([
    roleCodeOptions(),
    activeUserOptions(),
    fromId ? getProcessTemplate(fromId).catch(() => null) : Promise.resolve(null),
  ]);

  // Nhan ban tu mau co san: giu so do, doi ma va ten
  let meta: DesignerMeta = { code: '', name: '', category: 'hr', description: '', color: '', is_active: true };
  let graph: ProcessGraph = defaultProcessGraph();
  if (source) {
    const data = toEditorData(source);
    meta = { ...data.meta, code: `${data.meta.code}_COPY`.slice(0, 50), name: `${data.meta.name} (bản sao)`, is_active: true };
    graph = data.graph;
  }

  return (
    <>
      <PageHeader
        title={source ? `Nhân bản: ${source.name}` : 'Thêm mẫu quy trình'}
        description="Kéo thả các bước vào sơ đồ, nối luồng xử lý và nhánh duyệt / từ chối, khai báo người phụ trách và thời hạn từng bước."
        breadcrumbs={[{ label: 'Mẫu quy trình', href: '/processes/templates' }, { label: 'Thêm mới' }]}
      />
      <ProcessDesigner initialMeta={meta} initialGraph={graph} roles={roles} users={users} />
    </>
  );
}
