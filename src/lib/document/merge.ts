import type { MergeFieldDefinition } from '@/types/document';
import { escapeHtml } from './html';

/** Danh sach truong tron ho tro (hien canh trinh soan mau) */
export const MERGE_FIELDS: MergeFieldDefinition[] = [
  { key: 'employee.full_name', label: 'Họ tên nhân viên', group: 'Nhân viên' },
  { key: 'employee.employee_code', label: 'Mã nhân viên', group: 'Nhân viên' },
  { key: 'employee.gender', label: 'Giới tính', group: 'Nhân viên' },
  { key: 'employee.date_of_birth', label: 'Ngày sinh', group: 'Nhân viên' },
  { key: 'employee.place_of_birth', label: 'Nơi sinh', group: 'Nhân viên' },
  { key: 'employee.nationality', label: 'Quốc tịch', group: 'Nhân viên' },
  { key: 'employee.national_id', label: 'Số CCCD', group: 'Nhân viên' },
  { key: 'employee.national_id_issued_date', label: 'Ngày cấp CCCD', group: 'Nhân viên' },
  { key: 'employee.national_id_issued_place', label: 'Nơi cấp CCCD', group: 'Nhân viên' },
  { key: 'employee.tax_code', label: 'Mã số thuế', group: 'Nhân viên' },
  { key: 'employee.social_insurance_no', label: 'Số sổ BHXH', group: 'Nhân viên' },
  { key: 'employee.phone', label: 'Điện thoại', group: 'Nhân viên' },
  { key: 'employee.email', label: 'Email', group: 'Nhân viên' },
  { key: 'employee.current_address', label: 'Địa chỉ hiện tại', group: 'Nhân viên' },
  { key: 'employee.permanent_address', label: 'Hộ khẩu thường trú', group: 'Nhân viên' },
  { key: 'employee.position', label: 'Chức vụ', group: 'Nhân viên' },
  { key: 'employee.department', label: 'Phòng ban', group: 'Nhân viên' },
  { key: 'employee.hire_date', label: 'Ngày vào làm', group: 'Nhân viên' },
  { key: 'employee.base_salary', label: 'Lương cơ bản hiện tại', group: 'Nhân viên' },
  { key: 'employee.base_salary_words', label: 'Lương cơ bản (bằng chữ)', group: 'Nhân viên' },
  { key: 'employee.probation_end_date', label: 'Ngày kết thúc thử việc', group: 'Nhân viên' },
  { key: 'contract.contract_no', label: 'Số hợp đồng', group: 'Hợp đồng' },
  { key: 'contract.contract_type', label: 'Loại hợp đồng', group: 'Hợp đồng' },
  { key: 'contract.start_date', label: 'Ngày bắt đầu', group: 'Hợp đồng' },
  { key: 'contract.end_date', label: 'Ngày kết thúc', group: 'Hợp đồng' },
  { key: 'contract.signed_date', label: 'Ngày ký', group: 'Hợp đồng' },
  { key: 'contract.base_salary', label: 'Lương theo hợp đồng', group: 'Hợp đồng' },
  { key: 'contract.base_salary_words', label: 'Lương hợp đồng (bằng chữ)', group: 'Hợp đồng' },
  { key: 'contract.insurance_salary', label: 'Lương đóng bảo hiểm', group: 'Hợp đồng' },
  { key: 'contract.salary_rate', label: 'Tỷ lệ hưởng lương (%)', group: 'Hợp đồng' },
  { key: 'contract.working_hours_per_week', label: 'Số giờ làm / tuần', group: 'Hợp đồng' },
  { key: 'contract.job_description', label: 'Mô tả công việc', group: 'Hợp đồng' },
  { key: 'company.name', label: 'Tên công ty', group: 'Công ty' },
  { key: 'company.address', label: 'Địa chỉ công ty', group: 'Công ty' },
  { key: 'company.tax_code', label: 'Mã số thuế công ty', group: 'Công ty' },
  { key: 'company.phone', label: 'Điện thoại công ty', group: 'Công ty' },
  { key: 'company.representative', label: 'Người đại diện (ký HĐ)', group: 'Công ty' },
  { key: 'company.representative_position', label: 'Chức vụ người đại diện', group: 'Công ty' },
  { key: 'today', label: 'Ngày hiện tại (dd/mm/yyyy)', group: 'Khác' },
  { key: 'today_long', label: 'Ngày hiện tại dạng "ngày … tháng … năm …"', group: 'Khác' },
];

/** Gia tri truong tron: khoa phang dang 'employee.full_name' */
export type MergeValues = Record<string, string>;

/**
 * Thay {{khoa}} bang gia tri (da escape HTML).
 * Truong khong co du lieu -> hien "[…]" to vang de nguoi soan thay va bo sung.
 */
export function applyMergeFields(html: string, values: MergeValues): string {
  return html.replace(/\{\{\s*([a-z_]+(?:\.[a-z_]+)?)\s*\}\}/gi, (_m, key: string) => {
    const v = values[key.toLowerCase()];
    if (v === undefined || v === null || v === '') {
      return `<span>[${escapeHtml(key)}]</span>`;
    }
    return escapeHtml(v);
  });
}

/** Danh sach truong tron co trong mau (de canh bao truong khong hop le) */
export function extractMergeKeys(html: string): string[] {
  const keys = new Set<string>();
  for (const m of html.matchAll(/\{\{\s*([a-z_]+(?:\.[a-z_]+)?)\s*\}\}/gi)) keys.add(m[1].toLowerCase());
  return [...keys];
}

export function unknownMergeKeys(html: string): string[] {
  const known = new Set(MERGE_FIELDS.map((f) => f.key));
  return extractMergeKeys(html).filter((k) => !known.has(k));
}
