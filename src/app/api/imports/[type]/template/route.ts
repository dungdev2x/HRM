import { withAuth } from '@/lib/api';
import { excelResponse } from '@/lib/export/excel';
import { buildTemplate, templateFileName } from '@/services/import.service';
import { resolveImportType } from '../../_shared';

/** GET /api/imports/:type/template - tai file Excel mau */
export const GET = withAuth<{ type: string }>(
  async ({ params, user }) => {
    const type = resolveImportType(params.type, user);
    return excelResponse(await buildTemplate(type), templateFileName(type));
  },
  { module: 'imports', action: 'manage' },
);
