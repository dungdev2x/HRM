import { ok, withAuth } from '@/lib/api';
import { previewImport } from '@/services/import.service';
import { readUploadedWorkbook, resolveImportType } from '../../_shared';

/** POST /api/imports/:type/preview (multipart "file") - kiem tra tung dong, chua ghi du lieu */
export const POST = withAuth<{ type: string }>(
  async ({ req, params, user }) => {
    const type = resolveImportType(params.type, user);
    const file = await readUploadedWorkbook(req);
    return ok(await previewImport(type, file.name, file.buffer));
  },
  { module: 'imports', action: 'manage' },
);
