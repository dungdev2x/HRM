import { ok, withAuth } from '@/lib/api';
import { syncAutomaticPoints } from '@/services/points.service';

/** POST - HR chay ngay viec cong diem tu dong (an toan khi chay lai) */
export const POST = withAuth(
  async () => {
    const r = await syncAutomaticPoints();
    return ok(r, `Đã cộng ${r.inserted} khoản điểm mới (từ ${r.from} đến ${r.to})`);
  },
  { module: 'points', action: 'manage' },
);
