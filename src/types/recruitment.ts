import type { DateString, DateTimeString, EmploymentType, Gender, Timestamps } from './common';

export const JOB_POSTING_STATUSES = ['draft', 'open', 'closed', 'cancelled'] as const;
export type JobPostingStatus = (typeof JOB_POSTING_STATUSES)[number];
export const JOB_POSTING_STATUS_LABELS: Record<JobPostingStatus, string> = {
  draft: 'Nháp',
  open: 'Đang tuyển',
  closed: 'Đã đóng',
  cancelled: 'Đã hủy',
};

/** Ban ghi bang job_postings (tin tuyen dung) */
export interface JobPosting extends Timestamps {
  id: number;
  code: string;
  title: string;
  department_id: number | null;
  position_id: number | null;
  quantity: number;
  employment_type: EmploymentType;
  salary_min: number | null;
  salary_max: number | null;
  location: string | null;
  description: string | null;
  requirements: string | null;
  benefits: string | null;
  open_date: DateString | null;
  deadline: DateString | null;
  status: JobPostingStatus;
  created_by: number | null;
}

export interface JobPostingWithStats extends JobPosting {
  department_name: string | null;
  position_name: string | null;
  candidate_count: number;
  hired_count: number;
}

export const CANDIDATE_STAGES = ['applied', 'screening', 'interview', 'offer', 'hired', 'rejected'] as const;
export type CandidateStage = (typeof CANDIDATE_STAGES)[number];
export const CANDIDATE_STAGE_LABELS: Record<CandidateStage, string> = {
  applied: 'Mới ứng tuyển',
  screening: 'Sàng lọc hồ sơ',
  interview: 'Phỏng vấn',
  offer: 'Gửi offer',
  hired: 'Đã tuyển',
  rejected: 'Loại',
};

export const CANDIDATE_SOURCES = ['website', 'referral', 'linkedin', 'job_board', 'facebook', 'other'] as const;
export type CandidateSource = (typeof CANDIDATE_SOURCES)[number];
export const CANDIDATE_SOURCE_LABELS: Record<CandidateSource, string> = {
  website: 'Website công ty',
  referral: 'Nhân viên giới thiệu',
  linkedin: 'LinkedIn',
  job_board: 'Trang tuyển dụng',
  facebook: 'Facebook',
  other: 'Khác',
};

/** Ban ghi bang candidates (ung vien) */
export interface Candidate extends Timestamps {
  id: number;
  job_posting_id: number;
  full_name: string;
  email: string | null;
  phone: string | null;
  date_of_birth: DateString | null;
  gender: Gender | null;
  cv_url: string | null;
  source: CandidateSource;
  referrer_employee_id: number | null;
  expected_salary: number | null;
  years_of_experience: number | null;
  stage: CandidateStage;
  rating: number | null;
  notes: string | null;
  hired_employee_id: number | null;
  applied_at: DateString;
}

export interface CandidateWithJob extends Candidate {
  job_title: string;
  job_code: string;
  referrer_name: string | null;
  interview_count: number;
}

export const INTERVIEW_TYPES = ['phone', 'online', 'onsite'] as const;
export type InterviewType = (typeof INTERVIEW_TYPES)[number];
export const INTERVIEW_TYPE_LABELS: Record<InterviewType, string> = {
  phone: 'Điện thoại',
  online: 'Trực tuyến',
  onsite: 'Trực tiếp',
};

export const INTERVIEW_RESULTS = ['pending', 'passed', 'failed', 'no_show'] as const;
export type InterviewResult = (typeof INTERVIEW_RESULTS)[number];
export const INTERVIEW_RESULT_LABELS: Record<InterviewResult, string> = {
  pending: 'Chưa có kết quả',
  passed: 'Đạt',
  failed: 'Không đạt',
  no_show: 'Không đến',
};

/** Ban ghi bang interviews */
export interface Interview extends Timestamps {
  id: number;
  candidate_id: number;
  round: number;
  interview_type: InterviewType;
  scheduled_at: DateTimeString;
  duration_minutes: number;
  location: string | null;
  interviewer_id: number | null;
  result: InterviewResult;
  score: number | null;
  feedback: string | null;
}

export interface InterviewWithNames extends Interview {
  candidate_name: string;
  job_title: string;
  interviewer_name: string | null;
}
