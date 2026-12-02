import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { StatCard } from '@/components/ui/misc';
import { ACCRUAL_METHOD_LABELS } from '@/lib/leave-policy/defaults';
import { viDate } from '@/lib/leave-policy/dates';
import { formatDays } from '@/lib/leave-policy/engine';
import type { AccrualMethod, EntitlementBreakdown, ExplanationLine, MonthDetail } from '@/lib/leave-policy/types';
import { AccrualProjectionChart } from './AccrualProjectionChart';

export interface ExplanationEmployee {
  full_name: string;
  employee_code: string;
  department_name: string | null;
  hire_date: string;
  probation_end_date: string | null;
  termination_date: string | null;
}

export interface EntitlementExplanationProps {
  breakdown: EntitlementBreakdown;
  employee: ExplanationEmployee;
  leaveTypeName: string;
  policyName: string;
  accrualMethod: AccrualMethod;
  /** Chua cau hinh chinh sach: dang dung mac dinh theo luat */
  usingLegalDefault?: boolean;
  /** So lieu dang luu trong quy phep (de doi chieu) */
  storedEntitled?: number | null;
  balanceFlag?: string | null;
}

const TONE_ICON: Record<ExplanationLine['tone'], { dot: string; text: string }> = {
  normal: { dot: 'bg-slate-300', text: 'text-slate-700' },
  positive: { dot: 'bg-emerald-500', text: 'text-slate-800' },
  warning: { dot: 'bg-amber-500', text: 'text-amber-800' },
};

/** The giai thich chi tiet so ngay phep (dung cho HR mo phong va nhan vien tu xem) */
export function EntitlementExplanation({
  breakdown: b,
  employee,
  leaveTypeName,
  policyName,
  accrualMethod,
  usingLegalDefault = false,
  storedEntitled,
  balanceFlag,
}: EntitlementExplanationProps) {
  const columns: Column<MonthDetail>[] = [
    { key: 'label', header: 'Tháng', render: (m) => <span className="font-medium">{m.label}</span> },
    {
      key: 'workedDays',
      header: 'Ngày công',
      align: 'right',
      render: (m) => (m.employed ? `${formatDays(m.workedDays)}/${m.normalDays}` : <span className="text-slate-400">—</span>),
    },
    {
      key: 'counted',
      header: 'Tính phép',
      align: 'center',
      render: (m) => (m.counted ? <Badge tone="green">Có</Badge> : <Badge tone={m.excludedByUnpaid ? 'yellow' : 'gray'}>Không</Badge>),
    },
    { key: 'seniorityYears', header: 'Thâm niên', align: 'right', render: (m) => (m.employed ? `${m.seniorityYears} năm (+${formatDays(m.bonusDays)})` : '—') },
    { key: 'credit', header: 'Phép của tháng', align: 'right', render: (m) => formatDays(m.credit) },
    { key: 'accrued', header: 'Lũy kế', align: 'right', render: (m) => <strong>{formatDays(m.accrued)}</strong> },
    { key: 'carryAvailable', header: 'Phép chuyển sang', align: 'right', render: (m) => formatDays(m.carryAvailable) },
    { key: 'totalAvailable', header: 'Tổng có thể dùng', align: 'right', render: (m) => formatDays(m.totalAvailable) },
    { key: 'note', header: 'Ghi chú', render: (m) => <span className="text-xs text-slate-500">{m.note}</span> },
  ];

  const carryHint = b.carryOver.expiresOn
    ? b.carryOver.expiredDays > 0
      ? `Đã hủy ${formatDays(b.carryOver.expiredDays)} ngày hết hạn`
      : `Hạn dùng đến ${viDate(b.carryOver.expiresOn)}`
    : b.carryOver.days > 0
      ? 'Không giới hạn thời hạn'
      : 'Không có phép tồn năm trước';

  return (
    <div className="space-y-6">
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-lg font-semibold text-slate-900">
              {employee.full_name} <span className="text-sm font-normal text-slate-500">({employee.employee_code})</span>
            </p>
            <p className="mt-1 text-sm text-slate-500">
              {employee.department_name ?? 'Chưa phân phòng ban'} · Vào làm {viDate(employee.hire_date)}
              {employee.probation_end_date ? ` · Hết thử việc ${viDate(employee.probation_end_date)}` : ''}
              {employee.termination_date ? ` · Nghỉ việc ${viDate(employee.termination_date)}` : ''}
            </p>
          </div>
          <div className="text-right text-sm text-slate-500">
            <p>
              {leaveTypeName} năm {b.year} · tính đến ngày {viDate(b.asOf)}
            </p>
            <p className="mt-1">
              {usingLegalDefault ? <Badge tone="yellow">Chưa cấu hình — dùng mặc định theo luật</Badge> : <Badge tone="blue">{policyName}</Badge>}{' '}
              <Badge tone="gray">{ACCRUAL_METHOD_LABELS[accrualMethod]}</Badge>
            </p>
          </div>
        </div>
      </Card>

      {(b.isNegative || balanceFlag) && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800" role="alert">
          {balanceFlag ?? `Số ngày đã sử dụng vượt số được hưởng ${formatDays(-b.balance)} ngày. Hệ thống không tự trừ lại ngày đã nghỉ; bộ phận nhân sự cần xem xét.`}
        </div>
      )}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <StatCard label="Phép cả năm" value={formatDays(b.annualEntitlement)} hint={`${b.countedMonths}/12 tháng · thâm niên +${formatDays(b.seniorityBonusDays)}`} />
        <StatCard
          label="Đã tích lũy"
          value={formatDays(b.accruedToDate)}
          hint={storedEntitled !== undefined && storedEntitled !== null && storedEntitled !== b.accruedToDate ? `Đang lưu: ${formatDays(storedEntitled)} (chưa tính lại)` : `Đến ${viDate(b.asOf)}`}
          tone="purple"
        />
        <StatCard label="Phép chuyển sang" value={formatDays(b.carryOver.usable)} hint={carryHint} tone={b.carryOver.expiringDays > 0 ? 'yellow' : 'brand'} />
        <StatCard
          label="Đã dùng"
          value={formatDays(b.usedDays)}
          hint={`${b.pendingDays ? `Chờ duyệt ${formatDays(b.pendingDays)} · ` : ''}Điều chỉnh ${b.adjustmentDays > 0 ? '+' : ''}${formatDays(b.adjustmentDays)}`}
          tone="yellow"
        />
        <StatCard
          label="Có thể dùng ngay"
          value={formatDays(Math.max(0, b.usableNow))}
          hint={
            b.probationLockedDays > 0 && b.probationUsableFrom
              ? `Khóa ${formatDays(b.probationLockedDays)} ngày đến ${viDate(b.probationUsableFrom)}`
              : b.borrowableDays > 0
                ? `Được ứng trước tối đa ${formatDays(b.borrowableDays)} ngày`
                : 'Đã trừ đơn chờ duyệt'
          }
          tone={b.usableNow > 0 ? 'green' : 'red'}
        />
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-5">
        <Card title="Diễn giải từng bước" className="xl:col-span-3">
          <ol className="space-y-3">
            {b.lines.map((l, i) => (
              <li key={i} className="flex gap-3">
                <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${TONE_ICON[l.tone].dot}`} aria-hidden />
                <div>
                  <p className={`text-sm ${TONE_ICON[l.tone].text}`}>{l.text}</p>
                  {l.legal && <p className="mt-0.5 text-xs text-slate-400">Căn cứ: {l.legal}</p>}
                </div>
              </li>
            ))}
          </ol>
        </Card>
        <Card title={`Dự phóng phép năm ${b.year}`} className="xl:col-span-2">
          <AccrualProjectionChart months={b.months} year={b.year} />
          <p className="mt-3 text-xs text-slate-500">
            Giá trị cuối mỗi tháng, chưa trừ số ngày đã nghỉ. Phép chuyển sang giảm sau ngày hết hạn nếu chưa được sử dụng.
          </p>
        </Card>
      </div>

      <Card title="Chi tiết theo tháng" flush>
        <DataTable columns={columns} rows={b.months} rowKey={(m) => m.month} />
      </Card>
    </div>
  );
}
