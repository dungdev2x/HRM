/**
 * Danh muc bien co san cho cong thuc luong va ham dung gia tri bien cho tung nhan vien.
 *
 * Gia tri bien duoc lay tu chinh du lieu ma bo tinh luong da nap (cham cong, nghi phep, OT, phu cap,
 * thuong...) va tu ket qua tinh luong CO BAN (truoc khi cong cac thanh phan cong thuc), nen
 * con so trong cong thuc luon khop voi phieu luong.
 */
import type { PayrollCalculationInput, PayrollCalculationResult, PayrollConfig } from '../../types/payroll';

export type VariableGroup = 'salary' | 'workdays' | 'attendance' | 'income' | 'personal' | 'parameter';

export const VARIABLE_GROUP_LABELS: Record<VariableGroup, string> = {
  salary: 'Lương & hợp đồng',
  workdays: 'Ngày công',
  attendance: 'Chuyên cần',
  income: 'Thu nhập đã tính',
  personal: 'Nhân sự',
  parameter: 'Tham số hệ thống',
};

export interface PayrollVariableDef {
  code: string;
  label: string;
  group: VariableGroup;
  unit: 'VND' | 'ngày' | 'giờ' | 'lần' | 'phút' | 'tháng' | 'năm' | 'người' | '%' | '0/1';
  description: string;
}

export const PAYROLL_VARIABLES: PayrollVariableDef[] = [
  { code: 'LUONG_CB', label: 'Lương cơ bản', group: 'salary', unit: 'VND', description: 'Lương cơ bản trên hồ sơ nhân viên.' },
  { code: 'TY_LE_LUONG', label: 'Tỷ lệ hưởng lương', group: 'salary', unit: '%', description: 'Theo hợp đồng đang hiệu lực (thử việc thường là 85%), mặc định 100.' },
  { code: 'LUONG_THANG', label: 'Lương tháng thực hưởng', group: 'salary', unit: 'VND', description: 'LUONG_CB × TY_LE_LUONG / 100.' },
  { code: 'LUONG_BH', label: 'Lương đóng bảo hiểm', group: 'salary', unit: 'VND', description: 'Mức lương đóng BHXH trước khi áp trần; bằng 0 với thực tập sinh / cộng tác viên.' },

  { code: 'CONG_CHUAN', label: 'Công chuẩn', group: 'workdays', unit: 'ngày', description: 'Số ngày công chuẩn của kỳ lương.' },
  { code: 'NGAY_CONG', label: 'Ngày công thực tế', group: 'workdays', unit: 'ngày', description: 'Công chấm thực tế cộng ngày đi công tác.' },
  { code: 'NGAY_NGHI_PHEP', label: 'Nghỉ phép có lương', group: 'workdays', unit: 'ngày', description: 'Số ngày nghỉ có hưởng lương đã duyệt trong kỳ.' },
  { code: 'NGAY_NGHI_KHONG_LUONG', label: 'Nghỉ không lương', group: 'workdays', unit: 'ngày', description: 'Số ngày nghỉ không hưởng lương đã duyệt trong kỳ.' },
  { code: 'NGAY_LE', label: 'Nghỉ lễ hưởng lương', group: 'workdays', unit: 'ngày', description: 'Số ngày lễ hưởng lương rơi vào ngày làm việc.' },
  { code: 'NGAY_HUONG_LUONG', label: 'Tổng ngày hưởng lương', group: 'workdays', unit: 'ngày', description: 'NGAY_CONG + NGAY_NGHI_PHEP + NGAY_LE.' },

  { code: 'SO_LAN_DI_MUON', label: 'Số lần đi muộn', group: 'attendance', unit: 'lần', description: 'Số ngày có ghi nhận đi muộn trong kỳ.' },
  { code: 'PHUT_DI_MUON', label: 'Tổng phút đi muộn', group: 'attendance', unit: 'phút', description: 'Tổng số phút đi muộn trong kỳ.' },
  { code: 'SO_LAN_VE_SOM', label: 'Số lần về sớm', group: 'attendance', unit: 'lần', description: 'Số ngày có ghi nhận về sớm trong kỳ.' },
  { code: 'PHUT_VE_SOM', label: 'Tổng phút về sớm', group: 'attendance', unit: 'phút', description: 'Tổng số phút về sớm trong kỳ.' },
  { code: 'GIO_OT', label: 'Số giờ làm thêm', group: 'attendance', unit: 'giờ', description: 'Tổng giờ làm thêm đã duyệt và được trả tiền (không tính giờ quy đổi nghỉ bù).' },

  { code: 'LUONG_THEO_CONG', label: 'Lương theo ngày công', group: 'income', unit: 'VND', description: 'LUONG_THANG × NGAY_HUONG_LUONG / CONG_CHUAN (đã làm tròn).' },
  { code: 'TIEN_OT', label: 'Tiền làm thêm giờ', group: 'income', unit: 'VND', description: 'Tiền làm thêm giờ đã tính theo hệ số.' },
  { code: 'PHU_CAP', label: 'Tổng phụ cấp', group: 'income', unit: 'VND', description: 'Tổng các khoản phụ cấp đang hưởng trong kỳ.' },
  { code: 'THUONG', label: 'Khen thưởng', group: 'income', unit: 'VND', description: 'Tiền khen thưởng (quyết định khen thưởng đưa vào lương).' },
  { code: 'CONG_THEM_KHAC', label: 'Cộng thêm khác', group: 'income', unit: 'VND', description: 'Điều chỉnh cộng thêm thủ công và các đợt thưởng gắn với kỳ.' },
  { code: 'TONG_THU_NHAP', label: 'Tổng thu nhập (chưa gồm công thức)', group: 'income', unit: 'VND', description: 'Tổng thu nhập trước khi cộng các thành phần theo công thức.' },

  { code: 'THAM_NIEN_THANG', label: 'Thâm niên (tháng)', group: 'personal', unit: 'tháng', description: 'Số tháng làm việc tròn tính từ ngày vào làm đến cuối kỳ.' },
  { code: 'THAM_NIEN_NAM', label: 'Thâm niên (năm)', group: 'personal', unit: 'năm', description: 'Số năm làm việc tròn (THAM_NIEN_THANG / 12, làm tròn xuống).' },
  { code: 'SO_NGUOI_PHU_THUOC', label: 'Số người phụ thuộc', group: 'personal', unit: 'người', description: 'Người phụ thuộc được giảm trừ gia cảnh trong kỳ.' },
  { code: 'LA_DOAN_VIEN', label: 'Là đoàn viên công đoàn', group: 'personal', unit: '0/1', description: '1 nếu là đoàn viên, 0 nếu không.' },

  { code: 'LUONG_CO_SO', label: 'Lương cơ sở', group: 'parameter', unit: 'VND', description: 'Mức lương cơ sở trong cấu hình tính lương.' },
  { code: 'LUONG_TOI_THIEU_VUNG', label: 'Lương tối thiểu vùng', group: 'parameter', unit: 'VND', description: 'Mức lương tối thiểu vùng trong cấu hình tính lương.' },
];

export const PAYROLL_VARIABLE_CODES = PAYROLL_VARIABLES.map((v) => v.code);

/** So lieu bo sung ngoai PayrollCalculationInput (chuyen can, ngay vao lam) */
export interface PayrollFormulaStats {
  late_count: number;
  late_minutes: number;
  early_count: number;
  early_minutes: number;
  /** Ngay vao lam YYYY-MM-DD */
  hire_date: string;
  /** Ngay cuoi ky luong YYYY-MM-DD */
  period_end: string;
}

/** So thang tron giua 2 ngay YYYY-MM-DD (khong am) */
export function fullMonthsBetween(from: string, to: string): number {
  const [y1, m1, d1] = from.slice(0, 10).split('-').map(Number);
  const [y2, m2, d2] = to.slice(0, 10).split('-').map(Number);
  const months = (y2 - y1) * 12 + (m2 - m1) - (d2 < d1 ? 1 : 0);
  return Math.max(0, months);
}

/**
 * Dung bang gia tri bien cho 1 nhan vien.
 * @param base ket qua tinh luong co ban (chua co thanh phan cong thuc)
 */
export function buildPayrollVariables(
  input: PayrollCalculationInput,
  base: PayrollCalculationResult,
  config: PayrollConfig,
  stats: PayrollFormulaStats,
): Record<string, number> {
  const seniorityMonths = fullMonthsBetween(stats.hire_date, stats.period_end);
  return {
    LUONG_CB: input.base_salary,
    TY_LE_LUONG: input.salary_rate,
    LUONG_THANG: (input.base_salary * input.salary_rate) / 100,
    LUONG_BH: input.insurance_salary,

    CONG_CHUAN: input.standard_work_days,
    NGAY_CONG: input.actual_work_days,
    NGAY_NGHI_PHEP: input.paid_leave_days,
    NGAY_NGHI_KHONG_LUONG: input.unpaid_leave_days,
    NGAY_LE: input.holiday_days,
    NGAY_HUONG_LUONG: input.actual_work_days + input.paid_leave_days + input.holiday_days,

    SO_LAN_DI_MUON: stats.late_count,
    PHUT_DI_MUON: stats.late_minutes,
    SO_LAN_VE_SOM: stats.early_count,
    PHUT_VE_SOM: stats.early_minutes,
    GIO_OT: input.overtime.reduce((s, o) => s + o.hours, 0),

    LUONG_THEO_CONG: base.salary_by_workdays,
    TIEN_OT: base.overtime_pay,
    PHU_CAP: base.total_allowances,
    THUONG: input.bonus,
    CONG_THEM_KHAC: base.other_earnings,
    TONG_THU_NHAP: base.gross_income,

    THAM_NIEN_THANG: seniorityMonths,
    THAM_NIEN_NAM: Math.floor(seniorityMonths / 12),
    SO_NGUOI_PHU_THUOC: input.dependents_count,
    LA_DOAN_VIEN: input.is_union_member ? 1 : 0,

    LUONG_CO_SO: config.base_salary_reference,
    LUONG_TOI_THIEU_VUNG: config.regional_min_wage,
  };
}
