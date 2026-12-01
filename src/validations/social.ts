import { z } from 'zod';
import { bool, optionalId, optionalString, requiredId, requiredString } from '@/lib/validation';
import { REACTIONS } from '@/types/social';

export const createPostSchema = z.object({
  content: requiredString('Nội dung', 2000),
  image_url: optionalString(500),
  /** true = chi phong ban cua toi */
  department_only: bool(),
});
export type CreatePostInput = z.infer<typeof createPostSchema>;

export const commentSchema = z.object({
  content: requiredString('Bình luận', 1000),
});
export type CommentInput = z.infer<typeof commentSchema>;

export const reactionSchema = z.object({
  /** null = bo cam xuc */
  reaction: z.enum(REACTIONS).nullable(),
});
export type ReactionInput = z.infer<typeof reactionSchema>;

export const pinSchema = z.object({ is_pinned: z.coerce.boolean() });
export type PinInput = z.infer<typeof pinSchema>;

export const voteSchema = z.object({
  nominee_employee_id: requiredId('Đồng nghiệp được bình chọn'),
  reason: requiredString('Lý do', 500),
});
export type VoteInput = z.infer<typeof voteSchema>;

export const closeCampaignSchema = z.object({
  /** De trong = nguoi nhieu phieu nhat */
  winner_employee_id: optionalId(),
  winner_reason: optionalString(500),
});
export type CloseCampaignInput = z.infer<typeof closeCampaignSchema>;

export const rewardItemSchema = z.object({
  name: requiredString('Tên quà', 150),
  description: optionalString(500),
  image_url: optionalString(500),
  points_cost: z.coerce.number({ error: 'Số điểm là bắt buộc' }).int('Số điểm phải là số nguyên').min(1, 'Số điểm phải lớn hơn 0'),
  stock: z
    .union([z.coerce.number().int().min(0, 'Tồn kho không được âm'), z.null(), z.undefined(), z.literal('')])
    .optional()
    .transform((v) => (v === '' || v === undefined ? null : v)),
  is_active: bool(),
  sort_order: z.coerce.number().int().default(0),
});
export type RewardItemInput = z.infer<typeof rewardItemSchema>;

export const redeemSchema = z.object({
  reward_item_id: requiredId('Quà'),
  note: optionalString(500),
});
export type RedeemInput = z.infer<typeof redeemSchema>;

export const redemptionActionSchema = z.object({
  status: z.enum(['approved', 'delivered', 'rejected']),
  note: optionalString(500),
});
export type RedemptionActionInput = z.infer<typeof redemptionActionSchema>;

export const manualPointsSchema = z.object({
  employee_id: requiredId('Nhân viên'),
  points: z.coerce
    .number({ error: 'Số điểm là bắt buộc' })
    .int('Số điểm phải là số nguyên')
    .refine((v) => v !== 0, 'Số điểm phải khác 0')
    .refine((v) => Math.abs(v) <= 100000, 'Số điểm quá lớn'),
  reason: requiredString('Lý do', 255),
});
export type ManualPointsInput = z.infer<typeof manualPointsSchema>;
