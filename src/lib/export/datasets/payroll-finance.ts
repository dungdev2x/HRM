import 'server-only';
import { query, WhereBuilder } from '@/lib/db';
import { can } from '@/lib/permissions';
import {
  ASSET_CONDITION_LABELS,
  ASSET_STATUS_LABELS,
  CATEGORY_TYPE_LABELS,
  CLAIM_PAYMENT_METHOD_LABELS,
  DISCIPLINE_LEVEL_LABELS,
  EXPENSE_CLAIM_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  PAYROLL_PERIOD_STATUS_LABELS,
  PAYSLIP_STATUS_LABELS,
  REWARD_TYPE_LABELS,
  SALARY_ADVANCE_STATUS_LABELS,
  TRANSACTION_REFERENCE_TYPE_LABELS,
} from '@/types';
import {
  applyScope,
  col,
  F_DEPARTMENT,
  F_FROM,
  F_SEARCH,
  F_STATUS,
  F_TO,
  F_YEAR,
  labelOptions,
  mapLabels,
  MAX_EXPORT_ROWS,
  num,
  type DatasetRow,
  type ExportDataset,
} from '../dataset-types';

const payslips: ExportDataset = {
  key: 'payslips',
  title: 'Bảng lương chi tiết',
  group: 'Lương & tài chính',
  description: 'Phiếu lương theo kỳ: ngày công, thu nhập, bảo hiểm, thuế, thực lĩnh',
  module: 'payroll',
  action: 'manage',
  columns: [
    col('period_code', 'Kỳ lương'),
    col('employee_code', 'Mã NV'),
    col('employee_name', 'Nhân viên'),
    col('department_name', 'Phòng ban'),
    col('base_salary', 'Lương cơ bản', 'money'),
    col('actual_work_days', 'Công thực tế', 'decimal'),
    col('paid_leave_days', 'Nghỉ có lương', 'decimal', false),
    col('overtime_hours', 'Giờ tăng ca', 'decimal', false),
    col('salary_by_workdays', 'Lương theo công', 'money', false),
    col('overtime_pay', 'Lương tăng ca', 'money', false),
    col('total_allowances', 'Phụ cấp', 'money', false),
    col('bonus', 'Thưởng', 'money', false),
    col('gross_income', 'Tổng thu nhập', 'money'),
    col('insurance_total', 'Bảo hiểm NLĐ', 'money'),
    col('personal_income_tax', 'Thuế TNCN', 'money'),
    col('other_deductions_total', 'Khấu trừ khác', 'money', false),
    col('net_salary', 'Thực lĩnh', 'money'),
    col('bank_account_no', 'Số tài khoản', 'text', false),
    col('bank_name', 'Ngân hàng', 'text', false),
    col('status', 'Trạng thái', 'text', false),
  ],
  filters: [
    { name: 'period_id', label: 'Kỳ lương', type: 'select', source: 'payroll_periods' },
    F_DEPARTMENT,
    F_SEARCH('Tên, mã NV'),
  ],
  async fetch(f) {
    const w = new WhereBuilder();
    w.add('ps.payroll_period_id = ?', num(f.period_id));
    w.add('ps.department_id = ?', num(f.department_id));
    w.like(['e.full_name', 'e.employee_code'], f.search);
    const rows = await query<DatasetRow>(
      `SELECT ps.*, pp.code AS period_code, e.employee_code, e.full_name AS employee_name, d.name AS department_name,
              e.bank_account_no, e.bank_name,
              (ps.social_insurance + ps.health_insurance + ps.unemployment_insurance) AS insurance_total,
              (ps.penalty_deduction + ps.advance_deduction + ps.other_deductions + ps.union_fee) AS other_deductions_total
       FROM payslips ps JOIN payroll_periods pp ON pp.id = ps.payroll_period_id JOIN employees e ON e.id = ps.employee_id
       LEFT JOIN departments d ON d.id = ps.department_id
       ${w.sql()} ORDER BY pp.year DESC, pp.month DESC, e.employee_code LIMIT ${MAX_EXPORT_ROWS}`,
      w.params,
    );
    return mapLabels(rows, { status: PAYSLIP_STATUS_LABELS });
  },
};

const payrollPeriods: ExportDataset = {
  key: 'payroll_periods',
  title: 'Kỳ lương',
  group: 'Lương & tài chính',
  description: 'Tổng hợp quỹ lương từng kỳ',
  module: 'payroll',
  action: 'manage',
  columns: [
    col('code', 'Mã kỳ'),
    col('name', 'Tên kỳ'),
    col('start_date', 'Từ ngày', 'date'),
    col('end_date', 'Đến ngày', 'date'),
    col('standard_work_days', 'Công chuẩn', 'decimal'),
    col('payslip_count', 'Số phiếu', 'number'),
    col('total_gross', 'Tổng thu nhập', 'money'),
    col('total_net', 'Tổng thực lĩnh', 'money'),
    col('total_employer_cost', 'Chi phí công ty', 'money'),
    col('status', 'Trạng thái'),
  ],
  filters: [F_YEAR, F_STATUS(PAYROLL_PERIOD_STATUS_LABELS)],
  async fetch(f) {
    const w = new WhereBuilder();
    w.add('pp.year = ?', num(f.year));
    w.add('pp.status = ?', f.status);
    const rows = await query<DatasetRow>(
      `SELECT pp.*, (SELECT COUNT(*) FROM payslips ps WHERE ps.payroll_period_id = pp.id) AS payslip_count
       FROM payroll_periods pp ${w.sql()} ORDER BY pp.year DESC, pp.month DESC LIMIT ${MAX_EXPORT_ROWS}`,
      w.params,
    );
    return mapLabels(rows, { status: PAYROLL_PERIOD_STATUS_LABELS });
  },
};

const rewards: ExportDataset = {
  key: 'rewards',
  title: 'Khen thưởng - kỷ luật',
  group: 'Lương & tài chính',
  description: 'Quyết định khen thưởng / kỷ luật và số tiền',
  module: 'rewards',
  columns: [
    col('decision_date', 'Ngày quyết định', 'date'),
    col('decision_no', 'Số quyết định'),
    col('employee_code', 'Mã NV'),
    col('employee_name', 'Nhân viên'),
    col('department_name', 'Phòng ban'),
    col('record_type', 'Loại'),
    col('title', 'Nội dung'),
    col('discipline_level', 'Hình thức kỷ luật', 'text', false),
    col('amount', 'Số tiền', 'money'),
    col('period_code', 'Kỳ lương áp dụng', 'text', false),
  ],
  filters: [
    F_SEARCH('Tên, mã NV, nội dung'),
    { name: 'record_type', label: 'Loại', type: 'select', options: labelOptions(REWARD_TYPE_LABELS) },
    F_FROM,
    F_TO,
  ],
  async fetch(f, user) {
    const w = new WhereBuilder();
    await applyScope(w, user, 'rewards', 'r.employee_id');
    w.like(['e.full_name', 'e.employee_code', 'r.title'], f.search);
    w.add('r.record_type = ?', f.record_type);
    w.add('r.decision_date >= ?', f.from);
    w.add('r.decision_date <= ?', f.to);
    const rows = await query<DatasetRow>(
      `SELECT r.*, e.employee_code, e.full_name AS employee_name, d.name AS department_name, pp.code AS period_code
       FROM rewards_disciplines r JOIN employees e ON e.id = r.employee_id
       LEFT JOIN departments d ON d.id = e.department_id LEFT JOIN payroll_periods pp ON pp.id = r.payroll_period_id
       ${w.sql()} ORDER BY r.decision_date DESC LIMIT ${MAX_EXPORT_ROWS}`,
      w.params,
    );
    return mapLabels(rows, { record_type: REWARD_TYPE_LABELS, discipline_level: DISCIPLINE_LEVEL_LABELS });
  },
};

const expenseClaims: ExportDataset = {
  key: 'expense_claims',
  title: 'Đề nghị thanh toán',
  group: 'Lương & tài chính',
  description: 'Đề nghị thanh toán chi phí, số tiền và trạng thái',
  module: 'finance',
  columns: [
    col('claim_no', 'Số đề nghị'),
    col('expense_date', 'Ngày phát sinh', 'date'),
    col('employee_code', 'Mã NV'),
    col('employee_name', 'Nhân viên'),
    col('department_name', 'Phòng ban'),
    col('category_name', 'Danh mục'),
    col('title', 'Nội dung'),
    col('amount', 'Số tiền', 'money'),
    col('status', 'Trạng thái'),
    col('payment_method', 'Hình thức thanh toán', 'text', false),
    col('paid_at', 'Ngày thanh toán', 'datetime', false),
  ],
  filters: [
    F_SEARCH('Số đề nghị, tên, nội dung'),
    F_DEPARTMENT,
    { name: 'category_id', label: 'Danh mục', type: 'select', source: 'expense_categories' },
    F_STATUS(EXPENSE_CLAIM_STATUS_LABELS),
    F_FROM,
    F_TO,
  ],
  async fetch(f, user) {
    const w = new WhereBuilder();
    await applyScope(w, user, 'finance', 'c.employee_id');
    w.like(['c.claim_no', 'e.full_name', 'c.title'], f.search);
    w.add('e.department_id = ?', num(f.department_id));
    w.add('c.category_id = ?', num(f.category_id));
    w.add('c.status = ?', f.status);
    w.add('c.expense_date >= ?', f.from);
    w.add('c.expense_date <= ?', f.to);
    const rows = await query<DatasetRow>(
      `SELECT c.*, e.employee_code, e.full_name AS employee_name, d.name AS department_name, ec.name AS category_name
       FROM expense_claims c JOIN employees e ON e.id = c.employee_id JOIN expense_categories ec ON ec.id = c.category_id
       LEFT JOIN departments d ON d.id = e.department_id
       ${w.sql()} ORDER BY c.expense_date DESC LIMIT ${MAX_EXPORT_ROWS}`,
      w.params,
    );
    return mapLabels(rows, { status: EXPENSE_CLAIM_STATUS_LABELS, payment_method: CLAIM_PAYMENT_METHOD_LABELS });
  },
};

const salaryAdvances: ExportDataset = {
  key: 'salary_advances',
  title: 'Tạm ứng lương',
  group: 'Lương & tài chính',
  description: 'Đề nghị tạm ứng lương và kỳ khấu trừ',
  module: 'finance',
  columns: [
    col('request_date', 'Ngày đề nghị', 'date'),
    col('employee_code', 'Mã NV'),
    col('employee_name', 'Nhân viên'),
    col('department_name', 'Phòng ban'),
    col('amount', 'Số tiền', 'money'),
    col('reason', 'Lý do'),
    col('status', 'Trạng thái'),
    col('period_code', 'Kỳ khấu trừ', 'text', false),
  ],
  filters: [F_SEARCH('Tên, mã NV'), F_DEPARTMENT, F_STATUS(SALARY_ADVANCE_STATUS_LABELS), F_FROM, F_TO],
  async fetch(f, user) {
    const w = new WhereBuilder();
    await applyScope(w, user, 'finance', 'a.employee_id');
    w.like(['e.full_name', 'e.employee_code'], f.search);
    w.add('e.department_id = ?', num(f.department_id));
    w.add('a.status = ?', f.status);
    w.add('a.request_date >= ?', f.from);
    w.add('a.request_date <= ?', f.to);
    const rows = await query<DatasetRow>(
      `SELECT a.*, e.employee_code, e.full_name AS employee_name, d.name AS department_name, pp.code AS period_code
       FROM salary_advances a JOIN employees e ON e.id = a.employee_id
       LEFT JOIN departments d ON d.id = e.department_id LEFT JOIN payroll_periods pp ON pp.id = a.deducted_period_id
       ${w.sql()} ORDER BY a.request_date DESC LIMIT ${MAX_EXPORT_ROWS}`,
      w.params,
    );
    return mapLabels(rows, { status: SALARY_ADVANCE_STATUS_LABELS });
  },
};

const financeTransactions: ExportDataset = {
  key: 'finance_transactions',
  title: 'Sổ thu chi',
  group: 'Lương & tài chính',
  description: 'Các khoản thu, chi theo danh mục và phòng ban',
  module: 'finance',
  action: 'manage',
  columns: [
    col('transaction_no', 'Số phiếu'),
    col('transaction_date', 'Ngày', 'date'),
    col('transaction_type', 'Loại'),
    col('category_name', 'Danh mục'),
    col('department_name', 'Phòng ban'),
    col('employee_name', 'Nhân viên', 'text', false),
    col('description', 'Diễn giải'),
    col('payment_method', 'Hình thức', 'text', false),
    col('reference_type', 'Nguồn', 'text', false),
    col('income', 'Thu', 'money'),
    col('expense', 'Chi', 'money'),
  ],
  filters: [
    F_SEARCH('Số phiếu, diễn giải'),
    { name: 'transaction_type', label: 'Loại', type: 'select', options: labelOptions(CATEGORY_TYPE_LABELS) },
    { name: 'category_id', label: 'Danh mục', type: 'select', source: 'expense_categories' },
    F_DEPARTMENT,
    F_FROM,
    F_TO,
  ],
  async fetch(f) {
    const w = new WhereBuilder();
    w.like(['t.transaction_no', 't.description'], f.search);
    w.add('t.transaction_type = ?', f.transaction_type);
    w.add('t.category_id = ?', num(f.category_id));
    w.add('t.department_id = ?', num(f.department_id));
    w.add('t.transaction_date >= ?', f.from);
    w.add('t.transaction_date <= ?', f.to);
    const rows = await query<DatasetRow>(
      `SELECT t.*, ec.name AS category_name, d.name AS department_name, e.full_name AS employee_name,
              CASE WHEN t.transaction_type = 'income' THEN t.amount ELSE 0 END AS income,
              CASE WHEN t.transaction_type = 'expense' THEN t.amount ELSE 0 END AS expense
       FROM finance_transactions t LEFT JOIN expense_categories ec ON ec.id = t.category_id
       LEFT JOIN departments d ON d.id = t.department_id LEFT JOIN employees e ON e.id = t.employee_id
       ${w.sql()} ORDER BY t.transaction_date DESC, t.id DESC LIMIT ${MAX_EXPORT_ROWS}`,
      w.params,
    );
    return mapLabels(rows, {
      transaction_type: CATEGORY_TYPE_LABELS,
      payment_method: PAYMENT_METHOD_LABELS,
      reference_type: TRANSACTION_REFERENCE_TYPE_LABELS,
    });
  },
};

const departmentBudgets: ExportDataset = {
  key: 'department_budgets',
  title: 'Ngân sách phòng ban',
  group: 'Lương & tài chính',
  description: 'Ngân sách, đã chi và tỷ lệ sử dụng',
  module: 'finance',
  action: 'manage',
  columns: [
    col('year', 'Năm', 'text'),
    col('month', 'Tháng', 'text'),
    col('department_name', 'Phòng ban'),
    col('category_name', 'Danh mục'),
    col('amount', 'Ngân sách', 'money'),
    col('spent_amount', 'Đã chi', 'money'),
    col('usage_percent', 'Tỷ lệ sử dụng', 'percent'),
    col('note', 'Ghi chú', 'text', false),
  ],
  filters: [F_YEAR, F_DEPARTMENT],
  async fetch(f) {
    const w = new WhereBuilder();
    w.add('b.year = ?', num(f.year));
    w.add('b.department_id = ?', num(f.department_id));
    const rows = await query<DatasetRow & { amount: number; spent_amount: number }>(
      `SELECT b.*, d.name AS department_name, COALESCE(ec.name, 'Tất cả') AS category_name,
         (SELECT COALESCE(SUM(t.amount), 0) FROM finance_transactions t
          WHERE t.transaction_type = 'expense' AND t.department_id = b.department_id
            AND (b.category_id IS NULL OR t.category_id = b.category_id)
            AND YEAR(t.transaction_date) = b.year AND (b.month IS NULL OR MONTH(t.transaction_date) = b.month)) AS spent_amount
       FROM department_budgets b JOIN departments d ON d.id = b.department_id LEFT JOIN expense_categories ec ON ec.id = b.category_id
       ${w.sql()} ORDER BY b.year DESC, d.name LIMIT ${MAX_EXPORT_ROWS}`,
      w.params,
    );
    return rows.map((r) => ({
      ...r,
      month: r.month ?? 'Cả năm',
      usage_percent: Number(r.amount) > 0 ? Math.round((Number(r.spent_amount) / Number(r.amount)) * 1000) / 10 : 0,
    }));
  },
};

const assets: ExportDataset = {
  key: 'assets',
  title: 'Tài sản',
  group: 'Lương & tài chính',
  description: 'Danh mục tài sản, tình trạng và người đang giữ',
  module: 'assets',
  columns: [
    col('asset_code', 'Mã tài sản'),
    col('name', 'Tên tài sản'),
    col('category_name', 'Loại'),
    col('serial_no', 'Serial', 'text', false),
    col('department_name', 'Phòng ban quản lý'),
    col('holder_name', 'Người đang giữ'),
    col('status', 'Trạng thái'),
    col('asset_condition', 'Tình trạng'),
    col('purchase_date', 'Ngày mua', 'date', false),
    col('purchase_price', 'Giá mua', 'money', false),
    col('warranty_until', 'Bảo hành đến', 'date', false),
  ],
  filters: [
    F_SEARCH('Mã, tên, serial'),
    { name: 'category_id', label: 'Loại', type: 'select', source: 'asset_categories' },
    F_STATUS(ASSET_STATUS_LABELS),
    F_DEPARTMENT,
  ],
  async fetch(f, user) {
    const w = new WhereBuilder();
    // Nguoi khong co quyen quan ly chi xem tai san minh dang giu
    if (!can(user.role, 'assets', 'manage')) w.raw('a.current_holder_id = ?', user.employee_id ?? -1);
    w.like(['a.asset_code', 'a.name', 'a.serial_no'], f.search);
    w.add('a.category_id = ?', num(f.category_id));
    w.add('a.status = ?', f.status);
    w.add('a.department_id = ?', num(f.department_id));
    const rows = await query<DatasetRow>(
      `SELECT a.*, c.name AS category_name, d.name AS department_name, h.full_name AS holder_name
       FROM assets a LEFT JOIN asset_categories c ON c.id = a.category_id
       LEFT JOIN departments d ON d.id = a.department_id LEFT JOIN employees h ON h.id = a.current_holder_id
       ${w.sql()} ORDER BY a.asset_code LIMIT ${MAX_EXPORT_ROWS}`,
      w.params,
    );
    return mapLabels(rows, { status: ASSET_STATUS_LABELS, asset_condition: ASSET_CONDITION_LABELS });
  },
};

const assetAssignments: ExportDataset = {
  key: 'asset_assignments',
  title: 'Lịch sử cấp phát tài sản',
  group: 'Lương & tài chính',
  description: 'Cấp phát / thu hồi tài sản theo nhân viên',
  module: 'assets',
  action: 'manage',
  columns: [
    col('asset_code', 'Mã tài sản'),
    col('asset_name', 'Tài sản'),
    col('employee_code', 'Mã NV'),
    col('employee_name', 'Nhân viên'),
    col('assigned_date', 'Ngày cấp', 'date'),
    col('expected_return_date', 'Dự kiến trả', 'date', false),
    col('returned_date', 'Ngày trả', 'date'),
    col('condition_on_assign', 'Khi giao'),
    col('condition_on_return', 'Khi nhận lại'),
    col('note', 'Ghi chú', 'text', false),
  ],
  filters: [F_SEARCH('Tài sản, nhân viên'), F_FROM, F_TO],
  async fetch(f) {
    const w = new WhereBuilder();
    w.like(['a.asset_code', 'a.name', 'e.full_name', 'e.employee_code'], f.search);
    w.add('aa.assigned_date >= ?', f.from);
    w.add('aa.assigned_date <= ?', f.to);
    const rows = await query<DatasetRow>(
      `SELECT aa.*, a.asset_code, a.name AS asset_name, e.employee_code, e.full_name AS employee_name
       FROM asset_assignments aa JOIN assets a ON a.id = aa.asset_id JOIN employees e ON e.id = aa.employee_id
       ${w.sql()} ORDER BY aa.assigned_date DESC LIMIT ${MAX_EXPORT_ROWS}`,
      w.params,
    );
    return mapLabels(rows, { condition_on_assign: ASSET_CONDITION_LABELS, condition_on_return: ASSET_CONDITION_LABELS });
  },
};

export const PAYROLL_FINANCE_DATASETS: ExportDataset[] = [
  payslips,
  payrollPeriods,
  rewards,
  expenseClaims,
  salaryAdvances,
  financeTransactions,
  departmentBudgets,
  assets,
  assetAssignments,
];
