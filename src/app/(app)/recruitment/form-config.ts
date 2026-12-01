import type { FormSection } from '@/components/ui/EntityForm';
import {
  CANDIDATE_SOURCE_LABELS,
  CANDIDATE_STAGE_LABELS,
  EMPLOYMENT_TYPE_LABELS,
  GENDER_LABELS,
  INTERVIEW_RESULT_LABELS,
  INTERVIEW_TYPE_LABELS,
  JOB_POSTING_STATUS_LABELS,
  toOptions,
  type SelectOption,
} from '@/types';

export interface JobFormOptions {
  departments: SelectOption[];
  positions: SelectOption[];
}

export function jobPostingFormSections(opts: JobFormOptions): FormSection[] {
  return [
    {
      title: 'Thông tin tuyển dụng',
      fields: [
        { name: 'title', label: 'Tiêu đề vị trí', type: 'text', required: true, colSpan: 2 },
        { name: 'department_id', label: 'Phòng ban', type: 'select', options: opts.departments },
        { name: 'position_id', label: 'Chức vụ', type: 'select', options: opts.positions },
        { name: 'quantity', label: 'Số lượng cần tuyển', type: 'number', required: true, min: 1, step: 1 },
        { name: 'employment_type', label: 'Loại hình', type: 'select', required: true, options: toOptions(EMPLOYMENT_TYPE_LABELS) },
        { name: 'salary_min', label: 'Lương từ (VNĐ)', type: 'money' },
        { name: 'salary_max', label: 'Lương đến (VNĐ)', type: 'money' },
        { name: 'location', label: 'Nơi làm việc', type: 'text', colSpan: 2 },
        { name: 'open_date', label: 'Ngày mở tuyển', type: 'date' },
        { name: 'deadline', label: 'Hạn nộp hồ sơ', type: 'date' },
        { name: 'status', label: 'Trạng thái', type: 'select', required: true, options: toOptions(JOB_POSTING_STATUS_LABELS) },
      ],
    },
    {
      title: 'Mô tả',
      fields: [
        { name: 'description', label: 'Mô tả công việc', type: 'textarea', rows: 5 },
        { name: 'requirements', label: 'Yêu cầu ứng viên', type: 'textarea', rows: 5 },
        { name: 'benefits', label: 'Quyền lợi', type: 'textarea', rows: 4 },
      ],
    },
  ];
}

export interface CandidateFormOptions {
  jobs: SelectOption[];
  employees: SelectOption[];
}

export function candidateFormSections(opts: CandidateFormOptions): FormSection[] {
  return [
    {
      title: 'Thông tin ứng viên',
      fields: [
        { name: 'job_posting_id', label: 'Vị trí ứng tuyển', type: 'select', required: true, options: opts.jobs, colSpan: 2 },
        { name: 'full_name', label: 'Họ tên', type: 'text', required: true },
        { name: 'gender', label: 'Giới tính', type: 'select', options: toOptions(GENDER_LABELS) },
        { name: 'email', label: 'Email', type: 'email' },
        { name: 'phone', label: 'Điện thoại', type: 'text' },
        { name: 'date_of_birth', label: 'Ngày sinh', type: 'date' },
        { name: 'years_of_experience', label: 'Số năm kinh nghiệm', type: 'number', min: 0, step: 0.5 },
        { name: 'expected_salary', label: 'Mức lương mong muốn (VNĐ)', type: 'money' },
        { name: 'applied_at', label: 'Ngày ứng tuyển', type: 'date', required: true },
      ],
    },
    {
      title: 'Nguồn & đánh giá',
      fields: [
        { name: 'source', label: 'Nguồn ứng viên', type: 'select', required: true, options: toOptions(CANDIDATE_SOURCE_LABELS) },
        { name: 'referrer_employee_id', label: 'Người giới thiệu', type: 'select', options: opts.employees },
        { name: 'stage', label: 'Giai đoạn', type: 'select', required: true, options: toOptions(CANDIDATE_STAGE_LABELS).filter((o) => o.value !== 'hired') },
        { name: 'rating', label: 'Đánh giá (1-5)', type: 'number', min: 1, max: 5, step: 1 },
        { name: 'cv_url', label: 'CV ứng viên', type: 'file', colSpan: 2 },
        { name: 'notes', label: 'Ghi chú', type: 'textarea' },
      ],
    },
  ];
}

export function interviewFormSections(employees: SelectOption[], candidates?: SelectOption[]): FormSection[] {
  return [
    {
      fields: [
        ...(candidates
          ? [{ name: 'candidate_id', label: 'Ứng viên', type: 'select' as const, required: true, options: candidates, colSpan: 2 as const }]
          : []),
        { name: 'round', label: 'Vòng', type: 'number', required: true, min: 1, step: 1 },
        { name: 'interview_type', label: 'Hình thức', type: 'select', required: true, options: toOptions(INTERVIEW_TYPE_LABELS) },
        { name: 'scheduled_at', label: 'Thời gian', type: 'datetime-local', required: true },
        { name: 'duration_minutes', label: 'Thời lượng (phút)', type: 'number', min: 5, step: 5 },
        { name: 'interviewer_id', label: 'Người phỏng vấn', type: 'select', options: employees },
        { name: 'location', label: 'Địa điểm / Link họp', type: 'text' },
      ],
    },
  ];
}

export function interviewResultFormSections(): FormSection[] {
  return [
    {
      fields: [
        { name: 'result', label: 'Kết quả', type: 'select', required: true, options: toOptions(INTERVIEW_RESULT_LABELS) },
        { name: 'score', label: 'Điểm (0-100)', type: 'number', min: 0, max: 100, step: 1 },
        { name: 'feedback', label: 'Nhận xét', type: 'textarea', rows: 4 },
      ],
    },
  ];
}

export function hireFormSections(opts: JobFormOptions): FormSection[] {
  return [
    {
      fields: [
        { name: 'hire_date', label: 'Ngày vào làm', type: 'date', required: true },
        { name: 'base_salary', label: 'Lương cơ bản (VNĐ)', type: 'money', required: true },
        { name: 'department_id', label: 'Phòng ban', type: 'select', options: opts.departments, helpText: 'Bỏ trống = theo tin tuyển dụng' },
        { name: 'position_id', label: 'Chức vụ', type: 'select', options: opts.positions, helpText: 'Bỏ trống = theo tin tuyển dụng' },
        { name: 'probation_days', label: 'Số ngày thử việc', type: 'number', min: 0, max: 180, step: 1 },
      ],
    },
  ];
}
