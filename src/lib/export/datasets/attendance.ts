import 'server-only';
import { query, WhereBuilder } from '@/lib/db';
import { todayString } from '@/lib/format';
import { getAccessScope } from '@/lib/scope';
import { getMonthlySummary } from '@/services/attendance.service';
import { APPROVAL_STATUS_LABELS, ATTENDANCE_STATUS_LABELS, LEAVE_SESSION_LABELS, OVERTIME_TYPE_LABELS } from '@/types';
import {
  applyScope,
  col,
  F_DEPARTMENT,
  F_FROM,
  F_MONTH,
  F_SEARCH,
  F_STATUS,
  F_TO,
  F_YEAR,
  mapLabels,
  MAX_EXPORT_ROWS,
  num,
  type DatasetRow,
  type ExportDataset,
} from '../dataset-types';

const attendanceRecords: ExportDataset = {
  key: 'attendance_records',
  title: 'Dữ liệu chấm công',
  group: 'Chấm công & nghỉ phép',
  description: 'Giờ vào/ra, đi muộn, về sớm, số công theo từng ngày',
  module: 'attendance',
  columns: [
    col('work_date', 'Ngày', 'date'),
    col('employee_code', 'Mã NV'),
    col('employee_name', 'Nhân viên'),
    col('department_name', 'Phòng ban'),
    col('shift_name', 'Ca', 'text', false),
    col('check_in_at', 'Giờ vào', 'datetime'),
    col('check_out_at', 'Giờ ra', 'datetime'),
    col('late_minutes', 'Phút đi muộn', 'number'),
    col('early_leave_minutes', 'Phút về sớm', 'number'),
    col('worked_minutes', 'Phút làm việc', 'number', false),
    col('work_day_value', 'Số công', 'decimal'),
    col('status', 'Trạng thái'),
    col('note', 'Ghi chú', 'text', false),
  ],
  filters: [F_SEARCH('Tên, mã NV'), F_DEPARTMENT, F_FROM, F_TO, F_STATUS(ATTENDANCE_STATUS_LABELS)],
  async fetch(f, user) {
    const w = new WhereBuilder();
    await applyScope(w, user, 'attendance', 'ar.employee_id');
    w.like(['e.full_name', 'e.employee_code'], f.search);
    w.add('e.department_id = ?', num(f.department_id));
    w.add('ar.work_date >= ?', f.from);
    w.add('ar.work_date <= ?', f.to);
    w.add('ar.status = ?', f.status);
    w.add('ar.employee_id = ?', num(f.employee_id));
    const rows = await query<DatasetRow>(
      `SELECT ar.*, e.employee_code, e.full_name AS employee_name, d.name AS department_name, s.name AS shift_name
       FROM attendance_records ar JOIN employees e ON e.id = ar.employee_id
       LEFT JOIN departments d ON d.id = e.department_id LEFT JOIN work_shifts s ON s.id = ar.shift_id
       ${w.sql()} ORDER BY ar.work_date DESC, e.full_name LIMIT ${MAX_EXPORT_ROWS}`,
      w.params,
    );
    return mapLabels(rows, { status: ATTENDANCE_STATUS_LABELS });
  },
};

const attendanceSummary: ExportDataset = {
  key: 'attendance_summary',
  title: 'Bảng công tháng',
  group: 'Chấm công & nghỉ phép',
  description: 'Tổng hợp công, đi muộn, nghỉ phép, vắng, tăng ca theo nhân viên trong tháng',
  module: 'attendance',
  action: 'approve',
  columns: [
    col('employee_code', 'Mã NV'),
    col('employee_name', 'Nhân viên'),
    col('department_name', 'Phòng ban'),
    col('work_days', 'Ngày công', 'decimal'),
    col('late_count', 'Lần đi muộn', 'number'),
    col('late_minutes', 'Phút đi muộn', 'number'),
    col('early_leave_count', 'Lần về sớm', 'number'),
    col('leave_days', 'Ngày nghỉ phép', 'decimal'),
    col('absent_days', 'Ngày vắng', 'decimal'),
    col('overtime_hours', 'Giờ tăng ca', 'decimal'),
  ],
  filters: [F_YEAR, F_MONTH, F_DEPARTMENT],
  async fetch(f, user) {
    const today = todayString();
    const year = num(f.year) ?? Number(today.slice(0, 4));
    const month = num(f.month) ?? Number(today.slice(5, 7));
    const scope = await getAccessScope(user, 'attendance');
    const ids = scope.kind === 'all' ? null : scope.kind === 'team' ? scope.employeeIds : [scope.employeeId ?? -1];
    const rows = await getMonthlySummary(year, month, num(f.department_id), ids);
    return rows.map((r) => ({ ...r }) as DatasetRow);
  },
};

const leaveRequests: ExportDataset = {
  key: 'leave_requests',
  title: 'Đơn nghỉ phép',
  group: 'Chấm công & nghỉ phép',
  description: 'Đơn nghỉ phép theo nhân viên, loại nghỉ và trạng thái duyệt',
  module: 'leave',
  columns: [
    col('employee_code', 'Mã NV'),
    col('employee_name', 'Nhân viên'),
    col('department_name', 'Phòng ban'),
    col('leave_type_name', 'Loại nghỉ'),
    col('start_date', 'Từ ngày', 'date'),
    col('start_session', 'Buổi bắt đầu', 'text', false),
    col('end_date', 'Đến ngày', 'date'),
    col('end_session', 'Buổi kết thúc', 'text', false),
    col('total_days', 'Số ngày', 'decimal'),
    col('reason', 'Lý do'),
    col('status', 'Trạng thái'),
    col('approver_name', 'Người duyệt', 'text', false),
    col('created_at', 'Ngày tạo', 'datetime', false),
  ],
  filters: [
    F_SEARCH('Tên, mã NV'),
    F_DEPARTMENT,
    { name: 'leave_type_id', label: 'Loại nghỉ', type: 'select', source: 'leave_types' },
    F_STATUS(APPROVAL_STATUS_LABELS),
    F_FROM,
    F_TO,
  ],
  async fetch(f, user) {
    const w = new WhereBuilder();
    await applyScope(w, user, 'leave', 'lr.employee_id');
    w.like(['e.full_name', 'e.employee_code'], f.search);
    w.add('e.department_id = ?', num(f.department_id));
    w.add('lr.leave_type_id = ?', num(f.leave_type_id));
    w.add('lr.status = ?', f.status);
    w.add('lr.end_date >= ?', f.from);
    w.add('lr.start_date <= ?', f.to);
    const rows = await query<DatasetRow>(
      `SELECT lr.*, e.employee_code, e.full_name AS employee_name, d.name AS department_name, lt.name AS leave_type_name,
              u.full_name AS approver_name
       FROM leave_requests lr JOIN employees e ON e.id = lr.employee_id JOIN leave_types lt ON lt.id = lr.leave_type_id
       LEFT JOIN departments d ON d.id = e.department_id LEFT JOIN users u ON u.id = lr.approver_id
       ${w.sql()} ORDER BY lr.start_date DESC LIMIT ${MAX_EXPORT_ROWS}`,
      w.params,
    );
    return mapLabels(rows, { status: APPROVAL_STATUS_LABELS, start_session: LEAVE_SESSION_LABELS, end_session: LEAVE_SESSION_LABELS });
  },
};

const leaveBalances: ExportDataset = {
  key: 'leave_balances',
  title: 'Quỹ phép',
  group: 'Chấm công & nghỉ phép',
  description: 'Số ngày phép được hưởng, chuyển sang, đã dùng và còn lại theo năm',
  module: 'leave',
  columns: [
    col('employee_code', 'Mã NV'),
    col('employee_name', 'Nhân viên'),
    col('department_name', 'Phòng ban'),
    col('leave_type_name', 'Loại nghỉ'),
    col('year', 'Năm', 'text'),
    col('entitled_days', 'Được hưởng', 'decimal'),
    col('carried_over_days', 'Chuyển sang', 'decimal'),
    col('adjustment_days', 'Điều chỉnh', 'decimal', false),
    col('used_days', 'Đã dùng', 'decimal'),
    col('remaining_days', 'Còn lại', 'decimal'),
  ],
  filters: [F_SEARCH('Tên, mã NV'), F_DEPARTMENT, F_YEAR, { name: 'leave_type_id', label: 'Loại nghỉ', type: 'select', source: 'leave_types' }],
  async fetch(f, user) {
    const w = new WhereBuilder();
    await applyScope(w, user, 'leave', 'lb.employee_id');
    w.like(['e.full_name', 'e.employee_code'], f.search);
    w.add('e.department_id = ?', num(f.department_id));
    w.add('lb.year = ?', num(f.year) ?? Number(todayString().slice(0, 4)));
    w.add('lb.leave_type_id = ?', num(f.leave_type_id));
    return query<DatasetRow>(
      `SELECT lb.*, e.employee_code, e.full_name AS employee_name, d.name AS department_name, lt.name AS leave_type_name,
              (lb.entitled_days + lb.carried_over_days + lb.adjustment_days - lb.used_days) AS remaining_days
       FROM leave_balances lb JOIN employees e ON e.id = lb.employee_id JOIN leave_types lt ON lt.id = lb.leave_type_id
       LEFT JOIN departments d ON d.id = e.department_id
       ${w.sql()} ORDER BY e.employee_code, lt.name LIMIT ${MAX_EXPORT_ROWS}`,
      w.params,
    );
  },
};

const overtimeRequests: ExportDataset = {
  key: 'overtime_requests',
  title: 'Đơn làm thêm giờ',
  group: 'Chấm công & nghỉ phép',
  description: 'Đơn tăng ca: ngày, số giờ, hệ số và trạng thái duyệt',
  module: 'overtime',
  columns: [
    col('employee_code', 'Mã NV'),
    col('employee_name', 'Nhân viên'),
    col('department_name', 'Phòng ban'),
    col('work_date', 'Ngày', 'date'),
    col('start_time', 'Từ giờ'),
    col('end_time', 'Đến giờ'),
    col('hours', 'Số giờ', 'decimal'),
    col('overtime_type', 'Loại'),
    col('rate_multiplier', 'Hệ số', 'decimal', false),
    col('reason', 'Lý do', 'text', false),
    col('status', 'Trạng thái'),
    col('approver_name', 'Người duyệt', 'text', false),
  ],
  filters: [F_SEARCH('Tên, mã NV'), F_DEPARTMENT, F_STATUS(APPROVAL_STATUS_LABELS), F_FROM, F_TO],
  async fetch(f, user) {
    const w = new WhereBuilder();
    await applyScope(w, user, 'overtime', 'o.employee_id');
    w.like(['e.full_name', 'e.employee_code'], f.search);
    w.add('e.department_id = ?', num(f.department_id));
    w.add('o.status = ?', f.status);
    w.add('o.work_date >= ?', f.from);
    w.add('o.work_date <= ?', f.to);
    const rows = await query<DatasetRow>(
      `SELECT o.*, e.employee_code, e.full_name AS employee_name, d.name AS department_name, u.full_name AS approver_name
       FROM overtime_requests o JOIN employees e ON e.id = o.employee_id
       LEFT JOIN departments d ON d.id = e.department_id LEFT JOIN users u ON u.id = o.approver_id
       ${w.sql()} ORDER BY o.work_date DESC LIMIT ${MAX_EXPORT_ROWS}`,
      w.params,
    );
    return mapLabels(rows, { status: APPROVAL_STATUS_LABELS, overtime_type: OVERTIME_TYPE_LABELS });
  },
};

export const ATTENDANCE_DATASETS: ExportDataset[] = [attendanceRecords, attendanceSummary, leaveRequests, leaveBalances, overtimeRequests];
