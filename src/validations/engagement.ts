import { z } from 'zod';
import { bool, optionalDate, optionalId, optionalString, requiredId, requiredString } from '@/lib/validation';
import { FEEDBACK_CATEGORIES, FEEDBACK_STATUSES, KUDOS_EMOJIS, KUDOS_TAGS, QUESTION_TYPES, SURVEY_STATUSES, SURVEY_TYPES } from '@/types/engagement';

const questionSchema = z
  .object({
    question_type: z.enum(QUESTION_TYPES, { error: 'Loại câu hỏi không hợp lệ' }),
    text: requiredString('Nội dung câu hỏi', 500),
    options: z
      .array(z.string().trim().min(1).max(200))
      .max(20)
      .nullish()
      .transform((v) => (v && v.length ? v : null)),
    required: bool(),
  })
  .refine((q) => !['single_choice', 'multi_choice'].includes(q.question_type) || (q.options?.length ?? 0) >= 2, {
    message: 'Câu hỏi lựa chọn cần ít nhất 2 phương án',
    path: ['options'],
  });

export const surveySchema = z
  .object({
    title: requiredString('Tiêu đề', 255),
    description: optionalString(5000),
    survey_type: z.enum(SURVEY_TYPES).default('custom'),
    is_anonymous: bool(),
    start_date: optionalDate(),
    end_date: optionalDate(),
    target_department_id: optionalId(),
    questions: z.array(questionSchema).min(1, 'Khảo sát cần ít nhất 1 câu hỏi').max(50),
  })
  .refine((d) => !d.start_date || !d.end_date || d.start_date <= d.end_date, {
    message: 'Ngày kết thúc phải sau ngày bắt đầu',
    path: ['end_date'],
  });
export type SurveyInput = z.infer<typeof surveySchema>;
export type SurveyQuestionInput = z.infer<typeof questionSchema>;

export const surveyStatusSchema = z.object({ status: z.enum(SURVEY_STATUSES) });
export type SurveyStatusInput = z.infer<typeof surveyStatusSchema>;

export const surveyResponseSchema = z.object({
  answers: z
    .array(
      z.object({
        question_id: requiredId('Câu hỏi'),
        value_number: z.number().min(0).max(10).nullish(),
        value_text: z.string().trim().max(5000).nullish(),
        value_options: z.array(z.string().max(200)).max(20).nullish(),
      }),
    )
    .max(50),
});
export type SurveyResponseInput = z.infer<typeof surveyResponseSchema>;

export const kudosSchema = z.object({
  to_employee_id: requiredId('Đồng nghiệp'),
  value_tag: z.enum(KUDOS_TAGS, { error: 'Vui lòng chọn giá trị' }),
  message: requiredString('Lời cảm ơn', 1000),
  is_public: bool(),
});
export type KudosInput = z.infer<typeof kudosSchema>;

export const kudosReactionSchema = z.object({ emoji: z.enum(KUDOS_EMOJIS) });
export type KudosReactionInput = z.infer<typeof kudosReactionSchema>;

export const feedbackSchema = z.object({
  category: z.enum(FEEDBACK_CATEGORIES, { error: 'Vui lòng chọn loại góp ý' }),
  content: requiredString('Nội dung', 5000).refine((v) => v.length >= 10, 'Nội dung tối thiểu 10 ký tự'),
  department_id: optionalId(),
});
export type FeedbackInput = z.infer<typeof feedbackSchema>;

export const feedbackReplySchema = z.object({
  status: z.enum(FEEDBACK_STATUSES),
  hr_reply: optionalString(5000),
});
export type FeedbackReplyInput = z.infer<typeof feedbackReplySchema>;
