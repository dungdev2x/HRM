import { ColumnChart } from '@/components/charts/ColumnChart';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { formatCurrency, formatDate } from '@/lib/format';
import type { FinanceStats, HrStats, ManagerStats } from '@/services/dashboard.service';
import { getT } from '@/i18n/server';
import { DashboardSection, Kpi, KpiGrid, MiniList } from './ui';

/** Quan ly: tinh hinh nhom cap duoi + viec cho duyet */
export async function ManagerSection({ s }: { s: ManagerStats }) {
  const t = await getT();
  const pendingTotal = s.pending.leave + s.pending.overtime + s.pending.adjustments + s.pending.expenses + s.pending.resignations;
  return (
    <DashboardSection title={t('dash.team')} description={t('dash.team_desc')}>
      <KpiGrid cols={5}>
        <Kpi label="Thành viên" value={s.team_size} />
        <Kpi label="Có mặt hôm nay" value={`${s.present_today}/${s.team_size}`} tone={s.present_today < s.team_size - s.on_leave_today ? 'warning' : 'good'} />
        <Kpi label="Nghỉ phép hôm nay" value={s.on_leave_today} />
        <Kpi label="Lượt đi muộn tháng này" value={s.late_this_month} tone={s.late_this_month > s.team_size ? 'warning' : 'default'} />
        <Kpi
          label="Chờ bạn duyệt"
          value={pendingTotal}
          tone={pendingTotal > 0 ? 'warning' : 'good'}
          hint={`${s.pending.leave} phép · ${s.pending.overtime} làm thêm giờ · ${s.pending.adjustments} giải trình · ${s.pending.expenses} chi phí`}
          href="/leave?status=pending"
        />
      </KpiGrid>
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Số người chấm công 3 tuần gần nhất" className="lg:col-span-2">
          <ColumnChart
            categories={s.team_attendance.map((d) => formatDate(d.date).slice(0, 5))}
            tooltipTitles={s.team_attendance.map((d) => formatDate(d.date))}
            series={[{ name: 'Có mặt', values: s.team_attendance.map((d) => d.present) }]}
            height={200}
          />
        </Card>
        <Card title="Đi muộn nhiều nhất tháng này">
          <MiniList
            empty="Không có ai đi muộn"
            items={s.top_late.map((r, i) => ({ key: i, label: r.full_name, value: `${r.late_count} lần · ${r.late_minutes}p` }))}
          />
        </Card>
      </div>
    </DashboardSection>
  );
}

/** Nhan su: quy mo, viec can xu ly, canh bao */
export async function HrSection({ s }: { s: HrStats }) {
  const t = await getT();
  return (
    <DashboardSection title={t('dash.hr')} description={t('dash.hr_desc')}>
      <KpiGrid cols={4}>
        <Kpi label="Nhân sự đang làm việc" value={s.headcount} hint={`${s.active} chính thức · ${s.probation} thử việc`} href="/employees" />
        <Kpi
          label="Có mặt hôm nay"
          value={`${s.present_today}/${s.headcount}`}
          hint={`${s.late_today} đi muộn · ${s.on_leave_today} nghỉ phép`}
          href="/attendance"
        />
        <Kpi label="Biến động tháng này" value={`+${s.new_hires_month} / −${s.leavers_month}`} hint="tuyển mới, nghỉ việc" />
        <Kpi
          label="Đơn chờ duyệt"
          value={s.pending_leave + s.pending_overtime + s.pending_resignations}
          hint={`${s.pending_leave} phép · ${s.pending_overtime} làm thêm giờ · ${s.pending_resignations} nghỉ việc`}
          href="/leave?status=pending"
          tone={s.pending_leave + s.pending_overtime + s.pending_resignations > 0 ? 'warning' : 'default'}
        />
      </KpiGrid>
      <KpiGrid cols={4}>
        <Kpi label="Thử việc kết thúc trong 30 ngày" value={s.probation_ending_30d} tone={s.probation_ending_30d ? 'warning' : 'default'} href="/employees?status=probation" />
        <Kpi label="Hợp đồng hết hạn trong 30 ngày" value={s.contracts_expiring_30d} tone={s.contracts_expiring_30d ? 'warning' : 'default'} href="/contracts" />
        <Kpi label="Nhân viên chưa có HĐ hiệu lực" value={s.without_active_contract} tone={s.without_active_contract ? 'danger' : 'good'} href="/contracts" />
        <Kpi label="Tuyển dụng" value={`${s.open_jobs} tin`} hint={`${s.active_candidates} ứng viên · ${s.interviews_7d} buổi phỏng vấn trong 7 ngày`} href="/recruitment" />
      </KpiGrid>
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Hợp đồng sắp hết hạn">
          <MiniList
            empty="Không có hợp đồng sắp hết hạn"
            items={s.expiring_contracts.map((c) => ({
              key: c.id,
              label: c.employee_name,
              value: <Badge tone="orange">{formatDate(c.end_date)}</Badge>,
              href: `/contracts/${c.id}`,
            }))}
          />
        </Card>
        <Card title="Nhân viên thử việc">
          <MiniList
            empty="Không có nhân viên thử việc"
            items={s.probation_list.map((e) => ({
              key: e.id,
              label: e.full_name,
              value: `hết thử việc ${formatDate(e.probation_end_date)}`,
              href: `/employees/${e.id}`,
            }))}
          />
        </Card>
        <Card title="Sinh nhật 30 ngày tới">
          <MiniList
            empty="Không có sinh nhật"
            items={s.upcoming_birthdays.map((b) => ({
              key: b.id,
              label: (
                <>
                  {b.full_name} <span className="text-xs text-slate-400">{b.department_name}</span>
                </>
              ),
              value: formatDate(b.date_of_birth).slice(0, 5),
            }))}
          />
        </Card>
      </div>
    </DashboardSection>
  );
}

/** Luong & tai chinh */
export async function FinanceSection({ s, year }: { s: FinanceStats; year: number }) {
  const t = await getT();
  return (
    <DashboardSection title={t('dash.finance')} description={`${year}`}>
      <KpiGrid cols={4}>
        <Kpi
          label="Quỹ lương kỳ gần nhất"
          value={s.last_payroll ? formatCurrency(s.last_payroll.total_net) : '—'}
          hint={s.last_payroll ? `${s.last_payroll.name} · thực lĩnh` : 'Chưa có kỳ lương'}
          href={s.last_payroll ? `/payroll/${s.last_payroll.id}` : '/payroll'}
        />
        <Kpi label="Chi phí lương từ đầu năm" value={formatCurrency(s.payroll_cost_ytd)} hint="gồm BH doanh nghiệp đóng" />
        <Kpi
          label="Đề nghị thanh toán chờ duyệt"
          value={s.pending_claims}
          hint={`${formatCurrency(s.pending_claims_amount)} · chờ chi ${formatCurrency(s.approved_unpaid_amount)}`}
          tone={s.pending_claims ? 'warning' : 'default'}
          href="/finance/expense-claims"
        />
        <Kpi
          label="Tạm ứng chờ duyệt"
          value={s.pending_advances}
          hint={formatCurrency(s.pending_advances_amount)}
          tone={s.pending_advances ? 'warning' : 'default'}
          href="/finance/advances"
        />
      </KpiGrid>
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Thu chi theo tháng" className="lg:col-span-2">
          <ColumnChart
            categories={s.monthly_cashflow.map((m) => `T${m.month}`)}
            tooltipTitles={s.monthly_cashflow.map((m) => `Tháng ${m.month}/${year}`)}
            series={[
              { name: 'Thu', values: s.monthly_cashflow.map((m) => m.income) },
              { name: 'Chi', values: s.monthly_cashflow.map((m) => m.expense) },
            ]}
            valueFormat="currency"
          />
        </Card>
        {/* Luoi 3 hang bang nhau: moi the cao dung 1/3 cot (h-full tinh theo o luoi, khong tran) */}
        <div className="grid grid-rows-3 gap-4">
          <Kpi icon="banknotes" tone="good" label="Thu tháng này" value={formatCurrency(s.income_month)} href="/finance/transactions" />
          <Kpi icon="banknotes" label="Chi tháng này" value={formatCurrency(s.expense_month)} href="/finance/transactions" />
          <Kpi
            icon="chartPie"
            label="Ngân sách dùng trên 80%"
            value={s.budgets_over_80}
            tone={s.budgets_over_80 ? 'danger' : 'good'}
            hint="phòng ban hoặc hạng mục"
            href="/finance/budgets"
          />
        </div>
      </div>
    </DashboardSection>
  );
}
