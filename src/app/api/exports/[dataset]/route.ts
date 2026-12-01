import { withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { NotFoundError, ForbiddenError } from '@/lib/errors';
import { canUseDataset, describeFilters, filterValuesFrom, getDataset, pickColumns, sortRows } from '@/lib/export/datasets';
import { buildWorkbook, excelResponse } from '@/lib/export/excel';
import { buildTablePdf, pdfResponse } from '@/lib/export/pdf';
import { getSettings } from '@/services/settings.service';

type Params = { dataset: string };

/**
 * GET /api/exports/:dataset?format=xlsx|pdf&<bo loc>&columns=a,b,c&sort=col&dir=asc|desc
 * Xuat bat ky bo du lieu nao trong registry theo bo loc hien tai cua trang.
 */
export const GET = withAuth<Params>(async ({ req, params, user }) => {
  const ds = getDataset(params.dataset);
  if (!ds) throw new NotFoundError('Bộ dữ liệu');
  if (!canUseDataset(user, ds)) throw new ForbiddenError();

  const sp = req.nextUrl.searchParams;
  const format = sp.get('format') === 'pdf' ? 'pdf' : 'xlsx';
  const filters = filterValuesFrom(ds, sp);
  const columns = pickColumns(ds, sp.get('columns')?.split(',').filter(Boolean));
  const rows = sortRows(await ds.fetch(filters, user), sp.get('sort'), sp.get('dir') === 'desc' ? 'desc' : 'asc');
  const subtitle = await describeFilters(ds, filters);
  const title = sp.get('title') || ds.title;
  const stamp = new Date().toISOString().slice(0, 10);
  const fileBase = `${ds.key}-${stamp}`;

  await writeAudit({ user, action: 'export', entity: ds.key, description: `Xuất ${format.toUpperCase()}: ${title} (${rows.length} dòng)`, req });

  if (format === 'pdf') {
    const company = await getSettings('company').catch(() => ({}) as Record<string, string>);
    const buf = await buildTablePdf({
      title,
      subtitle: `${subtitle} · ${rows.length} dòng`,
      header: company['company.name'],
      columns: columns.map((c) => ({
        header: c.header,
        key: c.key,
        format: c.format === 'datetime' ? 'text' : c.format,
      })),
      rows,
      totals: columns.some((c) => c.format === 'money'),
    });
    return pdfResponse(buf, `${fileBase}.pdf`);
  }
  const buf = await buildWorkbook([
    {
      name: ds.title,
      title,
      subtitle,
      columns: columns.map((c) => ({ header: c.header, key: c.key, format: c.format, width: c.format === 'text' ? 22 : 16 })),
      rows,
      totals: columns.some((c) => c.format === 'money'),
    },
  ]);
  return excelResponse(buf, `${fileBase}.xlsx`);
});
