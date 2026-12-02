'use client';

import Link from 'next/link';
import { DatePicker } from '@/components/ui/DatePicker';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { useFeedback } from '@/components/feedback/ConfirmProvider';
import { SelectField } from '@/components/ui/SelectField';
import { apiRequest } from '@/lib/client-api';
import {
  QUESTION_TYPE_LABELS,
  QUESTION_TYPES,
  SURVEY_TYPE_LABELS,
  SURVEY_TYPES,
  type QuestionType,
  type SurveyType,
} from '@/types/engagement';

export interface BuilderQuestion {
  question_type: QuestionType;
  text: string;
  options: string[];
  required: boolean;
}

export interface BuilderSurvey {
  title: string;
  description: string;
  survey_type: SurveyType;
  is_anonymous: boolean;
  start_date: string;
  end_date: string;
  target_department_id: string;
  questions: BuilderQuestion[];
}

export interface SurveyBuilderProps {
  /** Co id = sua khao sat */
  surveyId?: number;
  initial: BuilderSurvey;
  departments: { value: string | number; label: string }[];
}

/** Mau eNPS chuan: 1 cau 0-10 + 2 cau mo */
const ENPS_TEMPLATE: BuilderQuestion[] = [
  { question_type: 'enps', text: 'Mức độ sẵn sàng giới thiệu công ty là nơi làm việc tốt cho bạn bè, người thân (0–10)?', options: [], required: true },
  { question_type: 'text', text: 'Điều gì khiến bạn chấm điểm như vậy?', options: [], required: false },
  { question_type: 'text', text: 'Công ty nên thay đổi điều gì để bạn gắn bó hơn?', options: [], required: false },
];

const PULSE_TEMPLATE: BuilderQuestion[] = [
  { question_type: 'rating_5', text: 'Bạn hài lòng với công việc hiện tại ở mức nào?', options: [], required: true },
  { question_type: 'rating_5', text: 'Bạn cảm thấy được quản lý trực tiếp hỗ trợ ở mức nào?', options: [], required: true },
  { question_type: 'single_choice', text: 'Khối lượng công việc gần đây của bạn', options: ['Quá ít', 'Vừa phải', 'Hơi nhiều', 'Quá tải'], required: true },
  { question_type: 'text', text: 'Góp ý thêm (nếu có)', options: [], required: false },
];

const needsOptions = (t: QuestionType): boolean => t === 'single_choice' || t === 'multi_choice';
const typeOptions = QUESTION_TYPES.map((t) => ({ value: t, label: QUESTION_TYPE_LABELS[t] }));

export function SurveyBuilder({ surveyId, initial, departments }: SurveyBuilderProps) {
  const router = useRouter();
  const { confirm } = useFeedback();
  const [s, setS] = useState<BuilderSurvey>(initial);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const set = <K extends keyof BuilderSurvey>(key: K, value: BuilderSurvey[K]): void => setS((prev) => ({ ...prev, [key]: value }));
  const setQ = (i: number, patch: Partial<BuilderQuestion>): void =>
    setS((prev) => ({ ...prev, questions: prev.questions.map((q, idx) => (idx === i ? { ...q, ...patch } : q)) }));
  const move = (i: number, dir: -1 | 1): void =>
    setS((prev) => {
      const qs = [...prev.questions];
      const j = i + dir;
      if (j < 0 || j >= qs.length) return prev;
      [qs[i], qs[j]] = [qs[j], qs[i]];
      return { ...prev, questions: qs };
    });

  async function applyTemplate(type: SurveyType): Promise<void> {
    const template = type === 'enps' ? ENPS_TEMPLATE : type === 'pulse' ? PULSE_TEMPLATE : null;
    if (
      template &&
      s.questions.some((q) => q.text.trim()) &&
      !(await confirm({
        title: 'Dùng bộ câu hỏi mẫu',
        description: `Danh sách câu hỏi hiện tại sẽ được thay bằng bộ câu hỏi mẫu “${SURVEY_TYPE_LABELS[type]}”. Nếu chọn Giữ nguyên, chỉ loại khảo sát được thay đổi.`,
        confirmLabel: 'Thay bằng câu hỏi mẫu',
        cancelLabel: 'Giữ nguyên',
        tone: 'warning',
      }))
    ) {
      set('survey_type', type);
      return;
    }
    setS((prev) => ({
      ...prev,
      survey_type: type,
      title: prev.title || (type === 'enps' ? 'Khảo sát mức độ gắn kết (eNPS)' : type === 'pulse' ? 'Khảo sát nhanh' : ''),
      questions: template ? template.map((q) => ({ ...q, options: [...q.options] })) : prev.questions,
    }));
  }

  async function onSubmit(e: FormEvent): Promise<void> {
    e.preventDefault();
    setError(null);
    setSaving(true);
    const body = {
      ...s,
      description: s.description || null,
      start_date: s.start_date || null,
      end_date: s.end_date || null,
      target_department_id: s.target_department_id || null,
      questions: s.questions.map((q) => ({ ...q, options: needsOptions(q.question_type) ? q.options.map((o) => o.trim()).filter(Boolean) : null })),
    };
    const res = surveyId
      ? await apiRequest<{ id: number }>(`/api/surveys/${surveyId}`, 'PUT', body)
      : await apiRequest<{ id: number }>('/api/surveys', 'POST', body);
    setSaving(false);
    if (!res.success) {
      setError(res.details ? `${res.error}: ${Object.values(res.details).flat().join('; ')}` : res.error);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    router.push(`/engagement/surveys/${surveyId ?? res.data.id}`);
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-6" data-tour="survey-builder">
      {error && <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
      <section className="card grid gap-4 p-5 md:grid-cols-2">
        <div className="md:col-span-2">
          <label className="label">Loại khảo sát</label>
          <div className="flex flex-wrap gap-2">
            {SURVEY_TYPES.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => void applyTemplate(t)}
                aria-pressed={s.survey_type === t}
                className={`rounded-md border px-3 py-1.5 text-sm ${s.survey_type === t ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-slate-300 text-slate-600 hover:bg-slate-50'}`}
              >
                {SURVEY_TYPE_LABELS[t]}
              </button>
            ))}
          </div>
          <p className="mt-1 text-xs text-slate-500">Chọn eNPS hoặc khảo sát nhanh để điền sẵn bộ câu hỏi mẫu.</p>
        </div>
        <div className="md:col-span-2">
          <label className="label" htmlFor="sv-title">
            Tiêu đề <span className="text-red-500">*</span>
          </label>
          <input id="sv-title" className="input" required value={s.title} onChange={(e) => set('title', e.target.value)} />
        </div>
        <div className="md:col-span-2">
          <label className="label" htmlFor="sv-desc">
            Lời giới thiệu
          </label>
          <textarea id="sv-desc" className="input" rows={2} value={s.description} onChange={(e) => set('description', e.target.value)} />
        </div>
        <div>
          <label className="label">Phạm vi</label>
          <SelectField options={departments} value={s.target_department_id} onChange={(v) => set('target_department_id', v)} emptyLabel="Toàn công ty" placeholder="Toàn công ty" />
        </div>
        <label className="flex items-center gap-2 pt-6 text-sm text-slate-700">
          <input type="checkbox" className="h-4 w-4 rounded border-slate-300" checked={s.is_anonymous} onChange={(e) => set('is_anonymous', e.target.checked)} />
          Ẩn danh (không lưu người trả lời cùng câu trả lời)
        </label>
        <div>
          <label className="label" htmlFor="sv-start">
            Ngày bắt đầu
          </label>
          <DatePicker id="sv-start" value={s.start_date} onChange={(v) => set('start_date', v)} clearable={false} />
        </div>
        <div>
          <label className="label" htmlFor="sv-end">
            Ngày kết thúc
          </label>
          <DatePicker id="sv-end" value={s.end_date} onChange={(v) => set('end_date', v)} min={s.start_date || undefined} clearable={false} />
        </div>
      </section>

      <section className="space-y-3">
        {s.questions.map((q, i) => (
          <div key={i} className="card p-4">
            <div className="mb-3 flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-50 text-xs font-semibold text-brand-700">{i + 1}</span>
              <div className="w-56">
                <SelectField options={typeOptions} value={q.question_type} clearable={false} searchable={false} onChange={(v) => setQ(i, { question_type: v as QuestionType, options: needsOptions(v as QuestionType) && q.options.length === 0 ? ['', ''] : q.options })} />
              </div>
              <label className="ml-2 flex items-center gap-1.5 text-xs text-slate-600">
                <input type="checkbox" className="h-4 w-4 rounded border-slate-300" checked={q.required} onChange={(e) => setQ(i, { required: e.target.checked })} />
                Bắt buộc
              </label>
              <span className="ml-auto flex gap-1">
                <button type="button" aria-label="Lên" onClick={() => move(i, -1)} disabled={i === 0} className="h-7 w-7 rounded border border-slate-200 text-slate-500 hover:bg-slate-50 disabled:opacity-30">
                  ↑
                </button>
                <button type="button" aria-label="Xuống" onClick={() => move(i, 1)} disabled={i === s.questions.length - 1} className="h-7 w-7 rounded border border-slate-200 text-slate-500 hover:bg-slate-50 disabled:opacity-30">
                  ↓
                </button>
                <button
                  type="button"
                  aria-label="Xóa câu hỏi"
                  onClick={() => setS((prev) => ({ ...prev, questions: prev.questions.filter((_, idx) => idx !== i) }))}
                  className="h-7 w-7 rounded border border-slate-200 text-red-500 hover:bg-red-50"
                >
                  ✕
                </button>
              </span>
            </div>
            <input className="input" placeholder="Nội dung câu hỏi" value={q.text} onChange={(e) => setQ(i, { text: e.target.value })} required />
            {needsOptions(q.question_type) && (
              <div className="mt-3 space-y-2 pl-4">
                {q.options.map((o, oi) => (
                  <div key={oi} className="flex items-center gap-2">
                    <span className="text-slate-400">{q.question_type === 'single_choice' ? '○' : '☐'}</span>
                    <input
                      className="input"
                      placeholder={`Phương án ${oi + 1}`}
                      value={o}
                      onChange={(e) => setQ(i, { options: q.options.map((x, xi) => (xi === oi ? e.target.value : x)) })}
                    />
                    <button type="button" aria-label="Xóa phương án" onClick={() => setQ(i, { options: q.options.filter((_, xi) => xi !== oi) })} className="text-sm text-slate-400 hover:text-red-600">
                      ✕
                    </button>
                  </div>
                ))}
                <button type="button" onClick={() => setQ(i, { options: [...q.options, ''] })} className="text-sm text-brand-700 hover:underline">
                  + Thêm phương án
                </button>
              </div>
            )}
          </div>
        ))}
        <button
          type="button"
          onClick={() => setS((prev) => ({ ...prev, questions: [...prev.questions, { question_type: 'rating_5', text: '', options: [], required: true }] }))}
          className="w-full rounded-lg border-2 border-dashed border-slate-300 py-3 text-sm font-medium text-slate-500 hover:border-brand-400 hover:text-brand-700"
        >
          + Thêm câu hỏi
        </button>
      </section>

      <div className="flex gap-2 border-t border-slate-200 pt-4">
        <button type="submit" disabled={saving} className="rounded-md bg-brand-600 px-5 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60">
          {saving ? 'Đang lưu...' : surveyId ? 'Lưu thay đổi' : 'Lưu nháp'}
        </button>
        <Link href={surveyId ? `/engagement/surveys/${surveyId}` : '/engagement/surveys'} className="rounded-md border border-slate-300 bg-white px-5 py-2 text-sm text-slate-600 hover:bg-slate-50">
          Hủy
        </Link>
      </div>
    </form>
  );
}
