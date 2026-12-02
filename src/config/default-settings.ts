/**
 * Gia tri cau hinh mac dinh cua he thong.
 * File nay KHONG duoc import code server (duoc dung boi script seed chay bang tsx).
 */
import type { SettingDefinition, TaxBracket } from '../types/payroll';

/** Bieu thue luy tien tung phan (5 bac) - can doi chieu voi quy dinh hien hanh */
export const DEFAULT_TAX_BRACKETS: TaxBracket[] = [
  { up_to: 10_000_000, rate: 0.05 },
  { up_to: 30_000_000, rate: 0.1 },
  { up_to: 60_000_000, rate: 0.2 },
  { up_to: 100_000_000, rate: 0.3 },
  { up_to: null, rate: 0.35 },
];

export const DEFAULT_SETTINGS: SettingDefinition[] = [
  // ---- Cong ty ----
  { key: 'company.name', value: 'Công ty TNHH HRM Demo', value_type: 'string', group_name: 'company', label: 'Tên công ty', description: null },
  { key: 'company.address', value: 'Hà Nội, Việt Nam', value_type: 'string', group_name: 'company', label: 'Địa chỉ', description: null },
  { key: 'company.tax_code', value: '0100000000', value_type: 'string', group_name: 'company', label: 'Mã số thuế', description: null },
  { key: 'company.phone', value: '024 0000 0000', value_type: 'string', group_name: 'company', label: 'Điện thoại', description: null },
  { key: 'company.email', value: 'hr@hrm.local', value_type: 'string', group_name: 'company', label: 'Email', description: null },

  // ---- Cham cong ----
  {
    key: 'attendance.work_weekdays',
    value: '1,2,3,4,5',
    value_type: 'string',
    group_name: 'attendance',
    label: 'Các thứ làm việc trong tuần',
    description: 'Danh sách thứ, phân cách bằng dấu phẩy: 1 = Thứ 2 ... 7 = Chủ nhật',
  },

  // ---- Luong / bao hiem / thue ----
  {
    key: 'payroll.personal_deduction',
    value: '15500000',
    value_type: 'number',
    group_name: 'payroll',
    label: 'Giảm trừ bản thân (VNĐ/tháng)',
    description: 'Áp dụng từ 01/01/2026 theo NQ 110/2025/UBTVQH15',
  },
  {
    key: 'payroll.dependent_deduction',
    value: '6200000',
    value_type: 'number',
    group_name: 'payroll',
    label: 'Giảm trừ mỗi người phụ thuộc (VNĐ/tháng)',
    description: 'Áp dụng từ 01/01/2026 theo NQ 110/2025/UBTVQH15',
  },
  {
    key: 'payroll.base_salary_reference',
    value: '2340000',
    value_type: 'number',
    group_name: 'payroll',
    label: 'Lương cơ sở (VNĐ)',
    description: 'Dùng tính mức trần đóng BHXH, BHYT',
  },
  {
    key: 'payroll.insurance_cap_multiplier',
    value: '20',
    value_type: 'number',
    group_name: 'payroll',
    label: 'Hệ số trần lương đóng bảo hiểm',
    description: 'Trần = hệ số × lương cơ sở (BHXH, BHYT) hoặc × lương tối thiểu vùng (BHTN)',
  },
  {
    key: 'payroll.regional_min_wage',
    value: '4960000',
    value_type: 'number',
    group_name: 'payroll',
    label: 'Lương tối thiểu vùng (VNĐ)',
    description: 'Vùng I năm 2026 - dùng tính trần BHTN',
  },
  { key: 'payroll.employee_si_rate', value: '0.08', value_type: 'number', group_name: 'payroll', label: 'Tỷ lệ BHXH người lao động', description: 'Ví dụ 0.08 = 8%' },
  { key: 'payroll.employee_hi_rate', value: '0.015', value_type: 'number', group_name: 'payroll', label: 'Tỷ lệ BHYT người lao động', description: 'Ví dụ 0.015 = 1,5%' },
  { key: 'payroll.employee_ui_rate', value: '0.01', value_type: 'number', group_name: 'payroll', label: 'Tỷ lệ BHTN người lao động', description: 'Ví dụ 0.01 = 1%' },
  { key: 'payroll.employer_si_rate', value: '0.175', value_type: 'number', group_name: 'payroll', label: 'Tỷ lệ BHXH doanh nghiệp', description: 'Gồm 0,5% quỹ TNLĐ-BNN' },
  { key: 'payroll.employer_hi_rate', value: '0.03', value_type: 'number', group_name: 'payroll', label: 'Tỷ lệ BHYT doanh nghiệp', description: null },
  { key: 'payroll.employer_ui_rate', value: '0.01', value_type: 'number', group_name: 'payroll', label: 'Tỷ lệ BHTN doanh nghiệp', description: null },
  {
    key: 'payroll.union_fee_rate',
    value: '0.01',
    value_type: 'number',
    group_name: 'payroll',
    label: 'Đoàn phí công đoàn (người lao động)',
    description: 'Chỉ thu của nhân viên là đoàn viên. Ví dụ 0.01 = 1% lương đóng bảo hiểm; 0 = không thu',
  },
  {
    key: 'payroll.union_fee_cap_multiplier',
    value: '0.1',
    value_type: 'number',
    group_name: 'payroll',
    label: 'Trần đoàn phí (hệ số × lương cơ sở)',
    description: 'Đoàn phí tối đa = hệ số × lương cơ sở (mặc định 10%)',
  },
  {
    key: 'payroll.flat_tax_rate',
    value: '0.1',
    value_type: 'number',
    group_name: 'payroll',
    label: 'Thuế suất khấu trừ cố định',
    description: 'Áp dụng cho cá nhân không ký HĐLĐ hoặc HĐLĐ dưới 3 tháng (mặc định 10%)',
  },
  {
    key: 'payroll.flat_tax_threshold',
    value: '2000000',
    value_type: 'number',
    group_name: 'payroll',
    label: 'Ngưỡng khấu trừ 10% (VNĐ/lần chi trả)',
    description: 'Tổng thu nhập từ mức này trở lên mới khấu trừ thuế 10%',
  },
  {
    key: 'payroll.employer_union_fee_rate',
    value: '0.02',
    value_type: 'number',
    group_name: 'payroll',
    label: 'Kinh phí công đoàn (doanh nghiệp)',
    description: 'Ví dụ 0.02 = 2% quỹ lương đóng bảo hiểm',
  },
  { key: 'payroll.standard_hours_per_day', value: '8', value_type: 'number', group_name: 'payroll', label: 'Số giờ làm chuẩn / ngày', description: null },
  {
    key: 'payroll.tax_brackets',
    value: JSON.stringify(DEFAULT_TAX_BRACKETS),
    value_type: 'json',
    group_name: 'payroll',
    label: 'Biểu thuế TNCN lũy tiến (JSON)',
    description:
      'Mảng [{"up_to": số hoặc null, "rate": tỷ lệ}]. Giá trị mặc định là biểu 5 bậc; có thể cấu hình, cần đối chiếu với quy định pháp luật hiện hành.',
  },

  // ---- Tai chinh ----
  {
    key: 'finance.max_advance_percent',
    value: '50',
    value_type: 'number',
    group_name: 'finance',
    label: 'Mức tạm ứng tối đa (% lương cơ bản)',
    description: null,
  },

  // ---- Dot 2: moi nhom chi them cau hinh tai vi tri danh dau cua minh ----
  // <settings:security-email-jobs>
  { key: 'security.max_login_attempts', value: '5', value_type: 'number', group_name: 'security', label: 'Số lần đăng nhập sai tối đa', description: 'Vượt quá sẽ tạm khóa tài khoản' },
  { key: 'security.lockout_minutes', value: '15', value_type: 'number', group_name: 'security', label: 'Thời gian tạm khóa (phút)', description: 'Sau khi đăng nhập sai quá số lần cho phép' },
  { key: 'security.password_min_length', value: '8', value_type: 'number', group_name: 'security', label: 'Độ dài mật khẩu tối thiểu', description: null },
  { key: 'security.password_require_complexity', value: '1', value_type: 'boolean', group_name: 'security', label: 'Mật khẩu phải có chữ hoa, chữ thường và chữ số', description: null },
  {
    key: 'security.require_2fa_roles',
    value: '',
    value_type: 'string',
    group_name: 'security',
    label: 'Vai trò bắt buộc xác thực 2 bước',
    description: 'Mã vai trò cách nhau dấu phẩy; người dùng thuộc các vai trò này phải bật 2FA trước khi dùng hệ thống. Để trống để không bắt buộc.',
  },
  { key: 'security.session_hours', value: '12', value_type: 'number', group_name: 'security', label: 'Thời gian giữ phiên đăng nhập (giờ)', description: null },
  { key: 'jobs.enabled', value: '1', value_type: 'boolean', group_name: 'jobs', label: 'Bật tác vụ tự động', description: 'Tắt để dừng bộ lập lịch trong tiến trình máy chủ (vẫn chạy tay được)' },
  { key: 'jobs.contract_expiry_notice_days', value: '30', value_type: 'number', group_name: 'jobs', label: 'Nhắc hợp đồng sắp hết hạn trước (ngày)', description: 'Nhắc thêm một lần khi còn 7 ngày' },
  { key: 'jobs.probation_notice_days', value: '15', value_type: 'number', group_name: 'jobs', label: 'Nhắc thử việc sắp kết thúc trước (ngày)', description: 'Nhắc thêm một lần khi còn 3 ngày' },
  { key: 'jobs.cleanup_days', value: '180', value_type: 'number', group_name: 'jobs', label: 'Xóa thông báo đã đọc / email đã gửi sau (ngày)', description: null },
  {
    key: 'imports.max_rows',
    value: '2000',
    value_type: 'number',
    group_name: 'general',
    label: 'Số dòng tối đa mỗi lần nhập Excel',
    description: 'Giới hạn để tránh quá tải khi nhập dữ liệu hàng loạt',
  },
  // <settings:import-reports>
  // <settings:approvals-leave>
  {
    key: 'approval.notify_requester_each_step',
    value: '1',
    value_type: 'boolean',
    group_name: 'attendance',
    label: 'Báo người gửi đơn sau mỗi bước duyệt',
    description: 'Gửi thông báo cho người gửi khi một bước được duyệt và đơn chuyển sang bước tiếp theo',
  },
  {
    key: 'leave.comp_hours_per_day',
    value: '8',
    value_type: 'number',
    group_name: 'attendance',
    label: 'Số giờ làm thêm quy đổi 1 ngày nghỉ bù',
    description: 'Giờ làm thêm ngày nghỉ / lễ được quy đổi thành ngày nghỉ bù theo tỷ lệ này (làm tròn 0,5 ngày)',
  },
  // <settings:payroll-ext>
  {
    key: 'payroll.bank_file_format',
    value: 'generic',
    value_type: 'string',
    group_name: 'payroll',
    label: 'Mẫu file chuyển khoản lương mặc định',
    description: 'generic | vcb | tcb | bidv. Mẫu cột chỉ mang tính tham khảo, cần đối chiếu với mẫu của ngân hàng trước khi dùng.',
  },
  // <settings:documents-onboarding>
  {
    key: 'onboarding.auto_checklist',
    value: 'true',
    value_type: 'boolean',
    group_name: 'onboarding',
    label: 'Tự tạo danh sách công việc khi tuyển mới / nghỉ việc',
    description: 'Dùng mẫu danh sách công việc mặc định',
  },
  {
    key: 'onboarding.probation_review_days',
    value: '15',
    value_type: 'number',
    group_name: 'onboarding',
    label: 'Tạo phiếu đánh giá thử việc trước (ngày)',
    description: 'Số ngày trước ngày kết thúc thử việc',
  },
  // <settings:selfservice-engagement>
  // <settings:social-gamification>
  {
    key: 'social.show_live_results',
    value: 'false',
    value_type: 'boolean',
    group_name: 'social',
    label: 'Hiện kết quả bình chọn trực tiếp cho mọi người',
    description: 'Tắt: chỉ Nhân sự xem được kết quả khi đang bình chọn; mọi người xem sau khi kết thúc',
  },
  { key: 'social.celebration_posts', value: 'true', value_type: 'boolean', group_name: 'social', label: 'Tự đăng lời chúc sinh nhật / kỷ niệm ngày vào làm', description: null },
  { key: 'points.on_time_day', value: '2', value_type: 'number', group_name: 'points', label: 'Điểm mỗi ngày đi làm đúng giờ', description: null },
  { key: 'points.streak_bonus_days', value: '20', value_type: 'number', group_name: 'points', label: 'Số ngày đúng giờ liên tiếp để nhận thưởng chuỗi', description: null },
  { key: 'points.streak_bonus', value: '50', value_type: 'number', group_name: 'points', label: 'Điểm thưởng khi đạt chuỗi ngày đúng giờ', description: null },
  { key: 'points.kudos_received', value: '10', value_type: 'number', group_name: 'points', label: 'Điểm mỗi lời ghi nhận nhận được', description: null },
  { key: 'points.training_completed', value: '30', value_type: 'number', group_name: 'points', label: 'Điểm khi hoàn thành một khóa đào tạo', description: null },
  { key: 'points.employee_of_month', value: '500', value_type: 'number', group_name: 'points', label: 'Điểm thưởng nhân viên của tháng', description: null },
  {
    key: 'points.sync_from',
    value: '',
    value_type: 'string',
    group_name: 'points',
    label: 'Tính điểm tự động từ ngày (để trống = từ đầu năm)',
    description: 'Định dạng YYYY-MM-DD',
  },
  // <settings:pwa-realtime>
];
