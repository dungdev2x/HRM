import type { DateTimeString } from './common';

export const POST_TYPES = ['post', 'birthday', 'anniversary', 'welcome', 'employee_of_month', 'announcement'] as const;
export type PostType = (typeof POST_TYPES)[number];
export const POST_TYPE_LABELS: Record<PostType, string> = {
  post: 'Bài viết',
  birthday: 'Sinh nhật',
  anniversary: 'Kỷ niệm ngày vào làm',
  welcome: 'Chào mừng thành viên mới',
  employee_of_month: 'Nhân viên của tháng',
  announcement: 'Thông báo',
};

export const REACTIONS = ['like', 'love', 'celebrate', 'clap'] as const;
export type ReactionType = (typeof REACTIONS)[number];
export const REACTION_EMOJI: Record<ReactionType, string> = {
  like: '👍',
  love: '❤️',
  celebrate: '🎉',
  clap: '👏',
};
export const REACTION_LABELS: Record<ReactionType, string> = {
  like: 'Thích',
  love: 'Yêu thích',
  celebrate: 'Chúc mừng',
  clap: 'Vỗ tay',
};

/** Ban ghi bang social_posts */
export interface SocialPost {
  id: number;
  author_user_id: number | null;
  author_employee_id: number | null;
  post_type: PostType;
  content: string;
  image_url: string | null;
  target_department_id: number | null;
  subject_employee_id: number | null;
  celebration_key: string | null;
  is_pinned: boolean;
  created_at: DateTimeString;
  updated_at: DateTimeString;
  deleted_at: DateTimeString | null;
}

/** Bai viet hien tren bang tin */
export interface FeedPost extends SocialPost {
  author_name: string | null;
  author_position: string | null;
  subject_name: string | null;
  target_department_name: string | null;
  comment_count: number;
  reaction_counts: Record<ReactionType, number>;
  /** Ten nguoi da tha cam xuc (toi da 20) */
  reactors: { name: string; reaction: ReactionType }[];
  my_reaction: ReactionType | null;
  can_delete: boolean;
}

export interface FeedPage {
  posts: FeedPost[];
  /** id de lay trang tiep theo (null = het) */
  next_cursor: number | null;
}

/** Ban ghi bang social_comments kem ten */
export interface SocialComment {
  id: number;
  post_id: number;
  user_id: number;
  user_name: string;
  content: string;
  created_at: DateTimeString;
  can_delete: boolean;
}

export const EOM_STATUSES = ['nominating', 'voting', 'closed'] as const;
export type EomStatus = (typeof EOM_STATUSES)[number];
export const EOM_STATUS_LABELS: Record<EomStatus, string> = {
  nominating: 'Đang đề cử',
  voting: 'Đang bình chọn',
  closed: 'Đã kết thúc',
};

/** Ban ghi bang eom_campaigns */
export interface EomCampaign {
  id: number;
  year: number;
  month: number;
  status: EomStatus;
  opens_at: DateTimeString;
  closes_at: DateTimeString | null;
  winner_employee_id: number | null;
  winner_reason: string | null;
  announced_post_id: number | null;
  created_by: number | null;
  created_at: DateTimeString;
}

export interface EomCampaignWithStats extends EomCampaign {
  vote_count: number;
  winner_name: string | null;
  winner_department: string | null;
  winner_position: string | null;
}

/** Ket qua binh chon theo ung vien */
export interface EomResult {
  employee_id: number;
  full_name: string;
  department_name: string | null;
  votes: number;
  /** Thoi diem dat so phieu cuoi cung (de phan xu hoa) */
  last_vote_at: DateTimeString;
}

export interface EomMyVote {
  nominee_employee_id: number;
  nominee_name: string;
  reason: string;
  created_at: DateTimeString;
}

/** Tom tat van hoa cho dashboard */
export interface CultureSummary {
  posts_this_week: number;
  eom: { year: number; month: number; status: EomStatus; vote_count: number; leader_or_winner: string | null } | null;
  top_points_this_month: { employee_id: number; full_name: string; points: number }[];
}
