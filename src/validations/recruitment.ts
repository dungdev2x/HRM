import { z } from 'zod';
import {
  optionalDate,
  optionalEmail,
  optionalId,
  optionalMoney,
  optionalString,
  requiredDate,
  requiredDateTime,
  requiredId,
  requiredString,
  money,
} from '@/lib/validation';
import {
  CANDIDATE_SOURCES,
  CANDIDATE_STAGES,
  EMPLOYMENT_TYPES,
  GENDERS,
  INTERVIEW_RESULTS,
  INTERVIEW_TYPES,
  JOB_POSTING_STATUSES,
} from '@/types';
import { nullableNumber } from './nullable-number';

export const jobPostingSchema = z
  .object({
    title: requiredString('Tiêu đề', 255),
    department_id: optionalId(),
    position_id: optionalId(),
    quantity: z.coerce.number({ error: 'Số lượng phải là số' }).int().min(1, 'Số lượng tối thiểu là 1').default(1),
    employment_type: z.enum(EMPLOYMENT_TYPES, { error: 'Loại hình không hợp lệ' }).default('full_time'),
    salary_min: optionalMoney(),
    salary_max: optionalMoney(),
    location: optionalString(255),
    description: optionalString(10000),
    requirements: optionalString(10000),
    benefits: optionalString(10000),
    open_date: optionalDate(),
    deadline: optionalDate(),
    status: z.enum(JOB_POSTING_STATUSES, { error: 'Trạng thái không hợp lệ' }).default('draft'),
  })
  .refine((d) => d.salary_min === null || d.salary_max === null || d.salary_min <= d.salary_max, {
    message: 'Lương tối thiểu phải nhỏ hơn hoặc bằng lương tối đa',
    path: ['salary_max'],
  })
  .refine((d) => !d.open_date || !d.deadline || d.open_date <= d.deadline, {
    message: 'Hạn nộp phải sau ngày mở tuyển',
    path: ['deadline'],
  });
export type JobPostingInput = z.infer<typeof jobPostingSchema>;

export const candidateSchema = z.object({
  job_posting_id: requiredId('Tin tuyển dụng'),
  full_name: requiredString('Họ tên', 150),
  email: optionalEmail(),
  phone: optionalString(30),
  date_of_birth: optionalDate(),
  gender: z
    .enum(GENDERS)
    .nullish()
    .or(z.literal(''))
    .transform((v) => (v ? v : null)),
  cv_url: optionalString(500),
  source: z.enum(CANDIDATE_SOURCES, { error: 'Nguồn không hợp lệ' }).default('website'),
  referrer_employee_id: optionalId(),
  expected_salary: optionalMoney(),
  years_of_experience: nullableNumber(z.number({ error: 'Phải là số' }).min(0, 'Không được âm').max(60, 'Tối đa 60 năm')),
  stage: z.enum(CANDIDATE_STAGES, { error: 'Giai đoạn không hợp lệ' }).default('applied'),
  rating: nullableNumber(z.number({ error: 'Phải là số' }).int().min(1, 'Đánh giá từ 1-5').max(5, 'Đánh giá từ 1-5')),
  notes: optionalString(5000),
  applied_at: requiredDate('Ngày ứng tuyển'),
});
export type CandidateInput = z.infer<typeof candidateSchema>;

export const candidateStageSchema = z.object({
  stage: z.enum(CANDIDATE_STAGES, { error: 'Giai đoạn không hợp lệ' }),
});
export type CandidateStageInput = z.infer<typeof candidateStageSchema>;

export const hireCandidateSchema = z.object({
  hire_date: requiredDate('Ngày vào làm'),
  base_salary: money('Lương cơ bản'),
  department_id: optionalId(),
  position_id: optionalId(),
  probation_days: z.coerce.number().int().min(0).max(180).default(60),
});
export type HireCandidateInput = z.infer<typeof hireCandidateSchema>;

export const interviewSchema = z.object({
  candidate_id: requiredId('Ứng viên'),
  round: z.coerce.number().int().min(1, 'Vòng tối thiểu là 1').max(20).default(1),
  interview_type: z.enum(INTERVIEW_TYPES, { error: 'Hình thức không hợp lệ' }).default('onsite'),
  scheduled_at: requiredDateTime('Thời gian phỏng vấn'),
  duration_minutes: z.coerce.number().int().min(5, 'Tối thiểu 5 phút').max(600).default(60),
  location: optionalString(255),
  interviewer_id: optionalId(),
});
export type InterviewInput = z.infer<typeof interviewSchema>;

export const interviewResultSchema = z.object({
  result: z.enum(INTERVIEW_RESULTS, { error: 'Kết quả không hợp lệ' }),
  score: nullableNumber(z.number({ error: 'Phải là số' }).int().min(0, 'Điểm từ 0-100').max(100, 'Điểm từ 0-100')),
  feedback: optionalString(5000),
});
export type InterviewResultInput = z.infer<typeof interviewResultSchema>;
