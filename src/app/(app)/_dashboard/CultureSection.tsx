import Link from 'next/link';
import { Card } from '@/components/ui/Card';
import { formatNumber } from '@/lib/format';
import type { CultureSummary, EngagementSummary } from '@/types';
import { DashboardSection, Kpi, KpiGrid } from './ui';

/** Khoi "Gắn kết & văn hóa": bang tin, nhan vien cua thang, diem thuong, eNPS, ghi nhan */
export function CultureSection({ culture, engagement, isHr }: { culture: CultureSummary; engagement: EngagementSummary; isHr: boolean }) {
  const eom = culture.eom;
  return (
    <DashboardSection
      title="Gắn kết & văn hóa"
      actions={
        <Link href="/social" className="text-sm text-brand-700 hover:underline">
          Mở bảng tin →
        </Link>
      }
    >
      <KpiGrid cols={4}>
        <Kpi icon="megaphone" label="Bài viết tuần này" value={culture.posts_this_week} href="/social" />
        <Kpi
          icon="userCircle"
          label={eom?.status === 'closed' ? `Nhân viên của tháng ${eom.month}/${eom.year}` : 'Bình chọn nhân viên của tháng'}
          value={eom?.leader_or_winner ?? '—'}
          hint={eom ? (eom.status === 'closed' ? 'Đã công bố' : `${eom.vote_count} phiếu · đang bình chọn`) : 'Chưa mở bình chọn'}
          href="/social/employee-of-month"
        />
        <Kpi icon="heart" label="Lời ghi nhận tháng này" value={engagement.kudos_this_month} href="/engagement" />
        {isHr ? (
          <Kpi
            icon="chartPie"
            label="eNPS gần nhất"
            value={engagement.latest_enps ? formatNumber(engagement.latest_enps.score) : '—'}
            hint={
              engagement.latest_enps
                ? `${engagement.latest_enps.responses} phản hồi · ${engagement.open_feedback} góp ý chưa xử lý`
                : `${engagement.open_feedback} góp ý chưa xử lý`
            }
            tone={engagement.latest_enps && engagement.latest_enps.score < 0 ? 'warning' : 'default'}
            href="/engagement/surveys"
          />
        ) : (
          <Kpi icon="chartPie" label="Khảo sát đang mở" value={engagement.open_surveys} hint="Ý kiến của bạn giúp công ty tốt hơn" href="/engagement/surveys" />
        )}
      </KpiGrid>
      {culture.top_points_this_month.length > 0 && (
        <Card title="Bảng xếp hạng điểm thưởng tháng này" actions={<Link href="/points" className="text-xs text-brand-700 hover:underline">Đổi quà</Link>}>
          <ol className="grid gap-3 sm:grid-cols-3">
            {culture.top_points_this_month.map((p, i) => (
              <li key={p.employee_id} className="flex items-center gap-3 rounded-lg border border-slate-200 px-3 py-2">
                <span className="text-2xl" aria-hidden="true">
                  {['🥇', '🥈', '🥉'][i] ?? '🏅'}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium text-slate-800">{p.full_name}</span>
                  <span className="block text-xs text-slate-500">{formatNumber(p.points)} điểm</span>
                </span>
              </li>
            ))}
          </ol>
        </Card>
      )}
    </DashboardSection>
  );
}
