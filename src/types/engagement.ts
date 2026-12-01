import type { DateString, DateTimeString, Timestamps } from './common';

// ------------------------------------------------------------------
// Khao sat / eNPS
// ------------------------------------------------------------------

export const SURVEY_TYPES = ['enps', 'pulse', 'custom'] as const;
export type SurveyType = (typeof SURVEY_TYPES)[number];
export const SURVEY_TYPE_LABELS: Record<SurveyType, string> = {
  enps: 'eNPS (mức độ gắn kết)',
  pulse: 'Khảo sát nhanh (pulse)',
  custom: 'Tùy chỉnh',
};

export const SURVEY_STATUSES = ['draft', 'open', 'closed'] as const;
export type SurveyStatus = (typeof SURVEY_STATUSES)[number];
export const SURVEY_STATUS_LABELS: Record<SurveyStatus, string> = {
  draft: 'Nháp',
  open: 'Đang mở',
  closed: 'Đã đóng',
};

export const QUESTION_TYPES = ['enps', 'rating_5', 'single_choice', 'multi_choice', 'text'] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number];
export const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  enps: 'Thang điểm 0–10 (eNPS)',
  rating_5: 'Đánh giá 1–5 sao',
  single_choice: 'Chọn một',
  multi_choice: 'Chọn nhiều',
  text: 'Trả lời tự do',
};

/** Ban ghi bang surveys */
export interface Survey extends Timestamps {
  id: number;
  title: string;
  description: string | null;
  survey_type: SurveyType;
  is_anonymous: boolean;
  start_date: DateString | null;
  end_date: DateString | null;
  status: SurveyStatus;
  target_department_id: number | null;
  created_by: number | null;
}

export interface SurveyWithStats extends Survey {
  target_department_name: string | null;
  question_count: number;
  response_count: number;
  /** So nhan vien thuoc pham vi khao sat (de tinh ty le tham gia) */
  target_count: number;
  /** Nguoi dang xem da tra loi chua */
  answered: boolean;
}

/** Ban ghi bang survey_questions */
export interface SurveyQuestion {
  id: number;
  survey_id: number;
  question_type: QuestionType;
  text: string;
  options: string[] | null;
  required: boolean;
  sort_order: number;
}

export interface SurveyDetail extends SurveyWithStats {
  questions: SurveyQuestion[];
}

/** Ket qua tong hop 1 cau hoi */
export interface QuestionResult {
  question: SurveyQuestion;
  answer_count: number;
  /** Trung binh (enps / rating_5) */
  average: number | null;
  /** Phan bo theo gia tri / lua chon */
  distribution: { label: string; value: number }[];
  /** eNPS: phan loai */
  enps: EnpsBreakdown | null;
  /** Cau tra loi tu do (chi voi text) */
  texts: string[];
}

export interface EnpsBreakdown {
  promoters: number;
  passives: number;
  detractors: number;
  total: number;
  /** = %promoters - %detractors, tu -100 den 100 */
  score: number;
}

export interface SurveyResults {
  survey: SurveyWithStats;
  response_count: number;
  questions: QuestionResult[];
  /** eNPS theo phong ban (chi phong ban co du so phan hoi toi thieu) */
  enps_by_department: { department_name: string; score: number; responses: number }[];
  /** Nguong an danh: nhom it hon so nay khong duoc hien rieng */
  anonymity_threshold: number;
}

/** Diem eNPS cua cac khao sat theo thoi gian */
export interface EnpsTrendPoint {
  survey_id: number;
  title: string;
  date: DateString;
  score: number;
  responses: number;
}

// ------------------------------------------------------------------
// Ghi nhan (kudos)
// ------------------------------------------------------------------

export const KUDOS_TAGS = ['teamwork', 'customer', 'innovation', 'ownership', 'helpful'] as const;
export type KudosTag = (typeof KUDOS_TAGS)[number];
export const KUDOS_TAG_LABELS: Record<KudosTag, string> = {
  teamwork: 'Tinh thần đồng đội',
  customer: 'Tận tâm với khách hàng',
  innovation: 'Sáng tạo, đổi mới',
  ownership: 'Trách nhiệm, chủ động',
  helpful: 'Nhiệt tình hỗ trợ',
};
export const KUDOS_TAG_ICONS: Record<KudosTag, string> = {
  teamwork: '🤝',
  customer: '💙',
  innovation: '💡',
  ownership: '🎯',
  helpful: '🙌',
};

/** Bieu tuong cam xuc cho phep */
export const KUDOS_EMOJIS = ['👏', '❤️', '🎉', '👍'] as const;
export type KudosEmoji = (typeof KUDOS_EMOJIS)[number];

/** Ban ghi bang kudos */
export interface Kudos {
  id: number;
  from_employee_id: number;
  to_employee_id: number;
  message: string;
  value_tag: KudosTag;
  is_public: boolean;
  created_at: DateTimeString;
}

export interface KudosReactionSummary {
  emoji: string;
  count: number;
  /** Nguoi dang xem da tha bieu tuong nay chua */
  mine: boolean;
}

export interface KudosWithNames extends Kudos {
  from_name: string;
  from_position: string | null;
  to_name: string;
  to_position: string | null;
  to_department: string | null;
  reactions: KudosReactionSummary[];
}

export interface KudosLeaderboardRow {
  employee_id: number;
  full_name: string;
  department_name: string | null;
  total: number;
}

// ------------------------------------------------------------------
// Gop y an danh
// ------------------------------------------------------------------

export const FEEDBACK_CATEGORIES = ['suggestion', 'complaint', 'question', 'other'] as const;
export type FeedbackCategory = (typeof FEEDBACK_CATEGORIES)[number];
export const FEEDBACK_CATEGORY_LABELS: Record<FeedbackCategory, string> = {
  suggestion: 'Đề xuất, góp ý',
  complaint: 'Phản ánh, khiếu nại',
  question: 'Câu hỏi',
  other: 'Khác',
};

export const FEEDBACK_STATUSES = ['new', 'in_review', 'resolved'] as const;
export type FeedbackStatus = (typeof FEEDBACK_STATUSES)[number];
export const FEEDBACK_STATUS_LABELS: Record<FeedbackStatus, string> = {
  new: 'Mới',
  in_review: 'Đang xem xét',
  resolved: 'Đã phản hồi',
};

/** Ban ghi bang anonymous_feedback (khong co thong tin nguoi gui) */
export interface AnonymousFeedback extends Timestamps {
  id: number;
  category: FeedbackCategory;
  content: string;
  department_id: number | null;
  status: FeedbackStatus;
  hr_reply: string | null;
  replied_at: DateTimeString | null;
  tracking_code: string;
}

export interface AnonymousFeedbackWithNames extends AnonymousFeedback {
  department_name: string | null;
}

/** Ket qua tra cuu bang ma (an noi dung nhay cam khong can thiet) */
export interface FeedbackLookup {
  category: FeedbackCategory;
  content: string;
  status: FeedbackStatus;
  hr_reply: string | null;
  replied_at: DateTimeString | null;
  created_at: DateTimeString;
}

/** Chi so gan ket tom tat cho bang dieu khien */
export interface EngagementSummary {
  latest_enps: { survey_id: number; title: string; score: number; responses: number } | null;
  kudos_this_month: number;
  open_feedback: number;
  open_surveys: number;
}
