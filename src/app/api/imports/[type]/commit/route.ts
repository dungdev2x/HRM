import { ok, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { commitImport } from '@/services/import.service';
import { readUploadedWorkbook, resolveImportType } from '../../_shared';

/** POST /api/imports/:type/commit (multipart "file") - ghi cac dong hop le, bo qua dong loi */
export const POST = withAuth<{ type: string }>(
  async ({ req, params, user }) => {
    const type = resolveImportType(params.type, user);
    const file = await readUploadedWorkbook(req);
    const result = await commitImport(type, file.name, file.buffer, user);
    await writeAudit({
      user,
      action: 'import',
      entity: type,
      entityId: result.job_id,
      description: `Nhập ${result.success}/${result.total} dòng từ ${file.name}`,
      req,
    });
    return ok(result, `Đã nhập ${result.success}/${result.total} dòng`);
  },
  { module: 'imports', action: 'manage' },
);
