import { ExportButtons } from '@/components/ui/ExportButtons';
import { ColumnChart } from '@/components/charts/ColumnChart';
import { DonutChart } from '@/components/charts/DonutChart';
import { HBarChart } from '@/components/charts/HBarChart';
import { LineChart } from '@/components/charts/LineChart';
import { Card } from '@/components/ui/Card';
import { DataTable } from '@/components/ui/DataTable';
import { FilterBar } from '@/components/ui/FilterBar';
import { formatCurrency, formatDate, formatNumber } from '@/lib/format';
import type { AdminStats } from '@/services/dashboard.service';
import { monthOptions, yearOptions } from '@/services/lookup.service';
import type { HrReport } from '@/services/report.service';
import { EMPLOYEE_STATUS_LABELS, GENDER_LABELS, type EmployeeStatus, type Gender } from '@/types';
import { getT } from '@/i18n/server';
import { DashboardSection, Kpi, KpiGrid } from './ui';

/** Phan tich nhan su (truoc day la trang Bao cao) */
export async function AnalyticsSection({ r, month }: { r: HrReport; month: number }) {
  const t = await getT();
  const hires = r.turnover.reduce((s, t) => s + t.hires, 0);
  const leavers = r.turnover.reduce((s, t) => s + t.leavers, 0);
  const payrollTotal = r.payroll_cost.reduce((s, p) => s + Number(p.total_employer_cost), 0);
  return (
    <DashboardSection
      title={t('dash.analytics')}
      description={t('dash.analytics_desc')}
      actions={
        <div className="flex flex-wrap items-end gap-3">
          <FilterBar
            bare
            basePath="/"
            values={{ year: String(r.year), month: String(month) }}
            fields={[
              { name: 'year', label: 'Năm', type: 'select', options: yearOptions() },
              { name: 'month', label: 'Tháng (chấm công)', type: 'select', options: monthOptions() },
            ]}
          />
          <ExportButtons endpoint="/api/exports/hr_analytics" params={{ year: String(r.year), month: String(month) }} />
        </div>
      }
    >
      <KpiGrid cols={5}>
        <Kpi label={`Tuyển mới năm ${r.year}`} value={hires} tone="good" />
        <Kpi label={`Nghỉ việc năm ${r.year}`} value={leavers} tone={leavers ? 'warning' : 'default'} />
        <Kpi label="Tỷ lệ nghỉ việc" value={`${formatNumber(r.turnover_rate)}%`} hint="nghỉ việc / nhân sự bình quân" />
        <Kpi label={`Chi phí lương ${r.year}`} value={formatCurrency(payrollTotal)} hint="gồm phần công ty đóng BH" />
        <Kpi label={`Đào tạo ${r.year}`} value={formatCurrency(r.training_cost)} hint={`${formatNumber(r.training_hours)} giờ (lượt)`} />
      </KpiGrid>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Nhân sự theo phòng ban">
          <HBarChart data={r.headcount_by_department} valueLabel="Nhân sự" />
        </Card>
        <Card title={`Biến động nhân sự năm ${r.year}`}>
          <ColumnChart
            categories={r.turnover.map((t) => `T${t.month}`)}
            tooltipTitles={r.turnover.map((t) => `Tháng ${t.month}/${r.year}`)}
            series={[
              { name: 'Tuyển mới', values: r.turnover.map((t) => t.hires) },
              { name: 'Nghỉ việc', values: r.turnover.map((t) => t.leavers) },
            ]}
          />
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2 xl:grid-cols-4">
        <Card title="Cơ cấu giới tính">
          <DonutChart
            data={r.gender_ratio.map((g) => ({ label: GENDER_LABELS[g.label as Gender] ?? g.label, value: g.value }))}
            centerLabel="nhân sự"
            size={140}
          />
        </Card>
        <Card title="Theo trạng thái">
          <DonutChart
            data={r.headcount_by_status.map((s) => ({ label: EMPLOYEE_STATUS_LABELS[s.label as EmployeeStatus] ?? s.label, value: s.value }))}
            centerLabel="hồ sơ"
            size={140}
          />
        </Card>
        <Card title="Theo độ tuổi">
          <ColumnChart categories={r.age_groups.map((a) => a.label)} series={[{ name: 'Nhân sự', values: r.age_groups.map((a) => a.value) }]} height={200} />
        </Card>
        <Card title="Theo thâm niên">
          <ColumnChart
            categories={r.seniority_groups.map((a) => a.label)}
            series={[{ name: 'Nhân sự', values: r.seniority_groups.map((a) => a.value) }]}
            height={200}
          />
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title={`Chi phí lương theo kỳ năm ${r.year}`}>
          <ColumnChart
            categories={r.payroll_cost.map((p) => p.code.slice(5) ? `T${Number(p.code.slice(5))}` : p.code)}
            tooltipTitles={r.payroll_cost.map((p) => `Kỳ ${p.code} · ${p.payslip_count} phiếu`)}
            series={[
              { name: 'Thực lĩnh', values: r.payroll_cost.map((p) => Number(p.total_net)) },
              { name: 'Tổng chi phí công ty', values: r.payroll_cost.map((p) => Number(p.total_employer_cost)) },
            ]}
            valueFormat="currency"
          />
        </Card>
        <Card title={`Ngày nghỉ phép đã duyệt năm ${r.year}`}>
          <HBarChart data={r.leave_by_type} valueLabel="Số ngày" valueFormat="decimal" />
        </Card>
      </div>

      <Card title={`Chấm công tháng ${month}/${r.year} theo phòng ban`} flush>
        <DataTable
          rows={r.attendance_by_department}
          rowKey={(a) => a.department_name}
          emptyText="Chưa có dữ liệu chấm công"
          columns={[
            { key: 'department_name', header: 'Phòng ban' },
            { key: 'employees', header: 'Số NV', align: 'right' },
            { key: 'work_days', header: 'Tổng công', align: 'right', render: (a) => formatNumber(a.work_days) },
            { key: 'late_count', header: 'Lượt đi muộn', align: 'right' },
            { key: 'late_minutes', header: 'Phút muộn', align: 'right' },
          ]}
        />
      </Card>
    </DashboardSection>
  );
}

const REQUEST_SERIES: { key: keyof Omit<AdminStats['requests_by_month'][number], 'month'>; name: string }[] = [
  { key: 'leave', name: 'Nghỉ phép' },
  { key: 'overtime', name: 'Tăng ca' },
  { key: 'expense', name: 'Thanh toán chi phí' },
  { key: 'advance', name: 'Tạm ứng' },
];

const ym = (v: string): string => `T${Number(v.slice(5))}/${v.slice(2, 4)}`;

/** Quan tri he thong: tai khoan, hoat dong, xu huong tong the */
export async function AdminSection({ s }: { s: AdminStats }) {
  const t = await getT();
  return (
    <DashboardSection title={t('dash.admin')} description={t('dash.admin_desc')}>
      <KpiGrid cols={5}>
        <Kpi label="Tài khoản hoạt động" value={`${s.users_active}/${s.users_total}`} href="/users" />
        <Kpi
          label="Chưa liên kết nhân viên"
          value={s.users_without_employee}
          hint="không dùng được tự phục vụ"
          tone={s.users_without_employee ? 'warning' : 'good'}
          href="/users"
        />
        <Kpi label="Đăng nhập hôm nay" value={s.logins_today} href="/audit-logs?action=login" />
        <Kpi label="Thao tác hôm nay" value={s.actions_today} href="/audit-logs" />
        <Kpi label="Vai trò" value={s.roles_total} hint={`${s.custom_roles} vai trò tùy chỉnh`} href="/roles" />
      </KpiGrid>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Quy mô nhân sự 12 tháng">
          <LineChart
            categories={s.headcount_trend.map((h) => ym(h.month))}
            series={[{ name: 'Nhân sự cuối tháng', values: s.headcount_trend.map((h) => h.total) }]}
            area
          />
        </Card>
        <Card title="Tỷ lệ chuyên cần 30 ngày gần nhất">
          <LineChart
            categories={s.attendance_rate.map((a) => formatDate(a.date).slice(0, 5))}
            tooltipTitles={s.attendance_rate.map((a) => formatDate(a.date))}
            series={[{ name: 'Đi làm / nhân sự', values: s.attendance_rate.map((a) => a.rate) }]}
            valueFormat="percent"
            yMaxHint={100}
            area
          />
        </Card>
        <Card title="Số đơn từ theo tháng">
          <ColumnChart
            categories={s.requests_by_month.map((r) => ym(r.month))}
            series={REQUEST_SERIES.map((rs) => ({ name: rs.name, values: s.requests_by_month.map((r) => r[rs.key]) }))}
          />
        </Card>
        <Card title="Tổng thu nhập và thực lĩnh theo kỳ lương">
          <LineChart
            categories={s.payroll_trend.map((p) => p.code)}
            series={[
              { name: 'Tổng thu nhập', values: s.payroll_trend.map((p) => p.gross) },
              { name: 'Thực lĩnh', values: s.payroll_trend.map((p) => p.net) },
            ]}
            valueFormat="currency"
          />
        </Card>
      </div>
      <Card title="Hoạt động hệ thống 14 ngày (số thao tác ghi nhật ký)">
        <ColumnChart
          categories={s.activity_by_day.map((a) => formatDate(a.date).slice(0, 5))}
          tooltipTitles={s.activity_by_day.map((a) => formatDate(a.date))}
          series={[{ name: 'Thao tác', values: s.activity_by_day.map((a) => a.total) }]}
          height={180}
        />
      </Card>
    </DashboardSection>
  );
}
