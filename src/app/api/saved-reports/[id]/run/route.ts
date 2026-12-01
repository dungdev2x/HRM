import { ok, parseId, withAuth } from '@/lib/api';
import { filterValuesFrom, getDataset } from '@/lib/export/datasets';
import { getSavedReport, runSavedReport } from '@/services/saved-report.service';

type Params = { id: string };

/** GET /api/saved-reports/:id/run?<bo loc ghi de> - chay bao cao da luu */
export const GET = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const report = await getSavedReport(id, user);
    const ds = getDataset(report.dataset_key);
    const sp = req.nextUrl.searchParams;
    const overrides = ds && sp.get('override') === '1' ? filterValuesFrom(ds, sp) : null;
    const { result, filters } = await runSavedReport(id, user, overrides);
    return ok({ ...result, filters });
  },
  { module: 'reports' },
);
