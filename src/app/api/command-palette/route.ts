import { ok, withAuth } from '@/lib/api';
import { quickActionsFor } from '@/services/search.service';

/** GET /api/command-palette -> hanh dong nhanh phu hop quyen nguoi dung */
export const GET = withAuth(async ({ user }) => ok({ actions: quickActionsFor(user) }));
