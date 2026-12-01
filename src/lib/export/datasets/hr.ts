import 'server-only';
import { query, WhereBuilder } from '@/lib/db';
import {
  CONTRACT_STATUS_LABELS,
  CONTRACT_TYPE_LABELS,
  EMPLOYEE_STATUS_LABELS,
  EMPLOYMENT_TYPE_LABELS,
  GENDER_LABELS,
  RESIGNATION_STATUS_LABELS,
} from '@/types';
import {
  applyScope,
  col,
  F_DEPARTMENT,
  F_FROM,
  F_SEARCH,
  F_STATUS,
  F_TO,
  labelOptions,
  mapLabels,
  MAX_EXPORT_ROWS,
  num,
  type DatasetRow,
  type ExportDataset,
} from '../dataset-types';

const employees: ExportDataset = {
  key: 'employees',
  title: 'Danh sách nhân viên',
  group: 'Nhân sự',
  description: 'Hồ sơ nhân viên: thông tin cá nhân, công việc, lương, ngân hàng',
  module: 'employees',
  columns: [
    col('employee_code', 'Mã NV'),
    col('full_name', 'Họ tên'),
    col('gender', 'Giới tính'),
    col('date_of_birth', 'Ngày sinh', 'date'),
    col('department_name', 'Phòng ban'),
    col('position_name', 'Chức vụ'),
    col('manager_name', 'Quản lý trực tiếp', 'text', false),
    col('employment_type', 'Loại hình', 'text', false),
    col('status', 'Trạng thái'),
    col('hire_date', 'Ngày vào làm', 'date'),
    col('termination_date', 'Ngày nghỉ việc', 'date', false),
    col('email', 'Email'),
    col('phone', 'Điện thoại'),
    col('national_id', 'Số CCCD', 'text', false),
    col('tax_code', 'Mã số thuế', 'text', false),
    col('social_insurance_no', 'Số sổ BHXH', 'text', false),
    col('base_salary', 'Lương cơ bản', 'money', false),
    col('bank_account_no', 'Số tài khoản', 'text', false),
    col('bank_name', 'Ngân hàng', 'text', false),
    col('current_address', 'Địa chỉ', 'text', false),
  ],
  filters: [
    F_SEARCH('Họ tên, mã NV, email'),
    F_DEPARTMENT,
    F_STATUS(EMPLOYEE_STATUS_LABELS),
    { name: 'employment_type', label: 'Loại hình', type: 'select', options: labelOptions(EMPLOYMENT_TYPE_LABELS) },
  ],
  async fetch(f, user) {
    const w = new WhereBuilder();
    w.raw('e.deleted_at IS NULL');
    await applyScope(w, user, 'employees', 'e.id');
    w.like(['e.full_name', 'e.employee_code', 'e.email'], f.search);
    w.add('e.department_id = ?', num(f.department_id));
    w.add('e.status = ?', f.status);
    w.add('e.employment_type = ?', f.employment_type);
    const rows = await query<DatasetRow>(
      `SELECT e.*, d.name AS department_name, p.name AS position_name, m.full_name AS manager_name
       FROM employees e
       LEFT JOIN departments d ON d.id = e.department_id
       LEFT JOIN positions p ON p.id = e.position_id
       LEFT JOIN employees m ON m.id = e.manager_id
       ${w.sql()} ORDER BY e.employee_code LIMIT ${MAX_EXPORT_ROWS}`,
      w.params,
    );
    return mapLabels(rows, { gender: GENDER_LABELS, status: EMPLOYEE_STATUS_LABELS, employment_type: EMPLOYMENT_TYPE_LABELS });
  },
};

const contracts: ExportDataset = {
  key: 'contracts',
  title: 'Hợp đồng lao động',
  group: 'Nhân sự',
  description: 'Danh sách hợp đồng, thời hạn và mức lương',
  module: 'contracts',
  columns: [
    col('contract_no', 'Số hợp đồng'),
    col('employee_code', 'Mã NV'),
    col('employee_name', 'Nhân viên'),
    col('department_name', 'Phòng ban'),
    col('contract_type', 'Loại hợp đồng'),
    col('start_date', 'Từ ngày', 'date'),
    col('end_date', 'Đến ngày', 'date'),
    col('base_salary', 'Lương cơ bản', 'money'),
    col('insurance_salary', 'Lương đóng BH', 'money', false),
    col('salary_rate', 'Tỷ lệ hưởng (%)', 'decimal', false),
    col('status', 'Trạng thái'),
    col('signed_date', 'Ngày ký', 'date', false),
  ],
  filters: [
    F_SEARCH('Số HĐ, tên, mã NV'),
    F_STATUS(CONTRACT_STATUS_LABELS),
    { name: 'contract_type', label: 'Loại hợp đồng', type: 'select', options: labelOptions(CONTRACT_TYPE_LABELS) },
    { name: 'expiring_days', label: 'Hết hạn trong (ngày)', type: 'number' },
  ],
  async fetch(f) {
    const w = new WhereBuilder();
    w.like(['c.contract_no', 'e.full_name', 'e.employee_code'], f.search);
    w.add('c.status = ?', f.status);
    w.add('c.contract_type = ?', f.contract_type);
    if (num(f.expiring_days)) {
      w.raw("c.status = 'active' AND c.end_date IS NOT NULL AND c.end_date BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL ? DAY)", num(f.expiring_days) ?? 30);
    }
    const rows = await query<DatasetRow>(
      `SELECT c.*, e.employee_code, e.full_name AS employee_name, d.name AS department_name
       FROM contracts c JOIN employees e ON e.id = c.employee_id LEFT JOIN departments d ON d.id = e.department_id
       ${w.sql()} ORDER BY c.start_date DESC LIMIT ${MAX_EXPORT_ROWS}`,
      w.params,
    );
    return mapLabels(rows, { contract_type: CONTRACT_TYPE_LABELS, status: CONTRACT_STATUS_LABELS });
  },
};

const resignations: ExportDataset = {
  key: 'resignations',
  title: 'Đơn nghỉ việc',
  group: 'Nhân sự',
  description: 'Đơn xin nghỉ việc, ngày nghỉ dự kiến và trạng thái xử lý',
  module: 'resignations',
  columns: [
    col('employee_code', 'Mã NV'),
    col('employee_name', 'Nhân viên'),
    col('department_name', 'Phòng ban'),
    col('submitted_date', 'Ngày nộp', 'date'),
    col('expected_last_day', 'Ngày nghỉ dự kiến', 'date'),
    col('approved_last_day', 'Ngày nghỉ được duyệt', 'date'),
    col('reason', 'Lý do'),
    col('status', 'Trạng thái'),
    col('approver_name', 'Người duyệt', 'text', false),
  ],
  filters: [F_SEARCH('Tên, mã NV'), F_STATUS(RESIGNATION_STATUS_LABELS), F_FROM, F_TO],
  async fetch(f, user) {
    const w = new WhereBuilder();
    await applyScope(w, user, 'resignations', 'r.employee_id');
    w.like(['e.full_name', 'e.employee_code'], f.search);
    w.add('r.status = ?', f.status);
    w.add('r.submitted_date >= ?', f.from);
    w.add('r.submitted_date <= ?', f.to);
    const rows = await query<DatasetRow>(
      `SELECT r.*, e.employee_code, e.full_name AS employee_name, d.name AS department_name, u.full_name AS approver_name
       FROM resignation_requests r JOIN employees e ON e.id = r.employee_id
       LEFT JOIN departments d ON d.id = e.department_id LEFT JOIN users u ON u.id = r.approver_id
       ${w.sql()} ORDER BY r.submitted_date DESC LIMIT ${MAX_EXPORT_ROWS}`,
      w.params,
    );
    return mapLabels(rows, { status: RESIGNATION_STATUS_LABELS });
  },
};

const users: ExportDataset = {
  key: 'users',
  title: 'Người dùng hệ thống',
  group: 'Hệ thống',
  description: 'Tài khoản đăng nhập, vai trò và lần đăng nhập gần nhất',
  module: 'users',
  columns: [
    col('email', 'Email'),
    col('full_name', 'Họ tên'),
    col('role_name', 'Vai trò'),
    col('employee_code', 'Mã NV'),
    col('is_active', 'Đang hoạt động'),
    col('last_login_at', 'Đăng nhập gần nhất', 'datetime'),
    col('created_at', 'Ngày tạo', 'datetime', false),
  ],
  filters: [
    F_SEARCH('Email, họ tên, mã NV'),
    { name: 'role', label: 'Vai trò', type: 'select', source: 'roles' },
    {
      name: 'is_active',
      label: 'Trạng thái',
      type: 'select',
      options: [
        { value: '1', label: 'Hoạt động' },
        { value: '0', label: 'Đã khóa' },
      ],
    },
  ],
  async fetch(f) {
    const w = new WhereBuilder();
    w.like(['u.email', 'u.full_name', 'e.employee_code'], f.search);
    w.add('u.role = ?', f.role);
    if (f.is_active === '1' || f.is_active === '0') w.raw('u.is_active = ?', Number(f.is_active));
    return query<DatasetRow>(
      `SELECT u.email, u.full_name, COALESCE(r.name, u.role) AS role_name, e.employee_code, u.is_active, u.last_login_at, u.created_at
       FROM users u LEFT JOIN employees e ON e.id = u.employee_id LEFT JOIN roles r ON r.code = u.role
       ${w.sql()} ORDER BY u.full_name LIMIT ${MAX_EXPORT_ROWS}`,
      w.params,
    );
  },
};

const auditLogs: ExportDataset = {
  key: 'audit_logs',
  title: 'Nhật ký hệ thống',
  group: 'Hệ thống',
  description: 'Lịch sử thao tác của người dùng',
  module: 'audit',
  columns: [
    col('created_at', 'Thời gian', 'datetime'),
    col('user_name', 'Người thực hiện'),
    col('action', 'Hành động'),
    col('entity', 'Đối tượng'),
    col('entity_id', 'ID', 'number'),
    col('description', 'Mô tả'),
    col('ip_address', 'IP', 'text', false),
  ],
  filters: [F_SEARCH('Người dùng, mô tả'), { name: 'entity', label: 'Đối tượng', type: 'search' }, { name: 'action', label: 'Hành động', type: 'search' }, F_FROM, F_TO],
  async fetch(f) {
    const w = new WhereBuilder();
    w.like(['a.description', 'u.email', 'u.full_name'], f.search);
    w.add('a.entity = ?', f.entity);
    w.add('a.action = ?', f.action);
    w.add('a.created_at >= ?', f.from);
    w.add('a.created_at < DATE_ADD(?, INTERVAL 1 DAY)', f.to);
    return query<DatasetRow>(
      `SELECT a.created_at, COALESCE(u.full_name, 'Hệ thống') AS user_name, a.action, a.entity, a.entity_id, a.description, a.ip_address
       FROM audit_logs a LEFT JOIN users u ON u.id = a.user_id
       ${w.sql()} ORDER BY a.id DESC LIMIT ${MAX_EXPORT_ROWS}`,
      w.params,
    );
  },
};

export const HR_DATASETS: ExportDataset[] = [employees, contracts, resignations, users, auditLogs];
