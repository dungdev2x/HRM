import { ok, withAuth } from '@/lib/api';
import { ensureUpcomingProbationReviews } from '@/services/probation.service';

/** POST -> tao phieu cho nhan vien sap het thu viec (theo cau hinh so ngay) */
export const POST = withAuth(
  async () => {
    const count = await ensureUpcomingProbationReviews();
    return ok({ count }, count ? `Đã tạo ${count} phiếu đánh giá` : 'Không có nhân viên nào cần tạo phiếu');
  },
  { module: 'onboarding', action: 'manage' },
);
