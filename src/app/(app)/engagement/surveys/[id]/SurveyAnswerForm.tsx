'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { apiRequest } from '@/lib/client-api';
import type { SurveyQuestion } from '@/types/engagement';

interface AnswerState {
  value_number: number | null;
  value_text: string;
  value_options: string[];
}

const EMPTY: AnswerState = { value_number: null, value_text: '', value_options: [] };

/** Form tra loi khao sat */
export function SurveyAnswerForm({ surveyId, questions }: { surveyId: number; questions: SurveyQuestion[] }) {
  const router = useRouter();
  const [answers, setAnswers] = useState<Record<number, AnswerState>>({});
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const get = (id: number): AnswerState => answers[id] ?? EMPTY;
  const set = (id: number, patch: Partial<AnswerState>): void => setAnswers((a) => ({ ...a, [id]: { ...(a[id] ?? EMPTY), ...patch } }));

  async function onSubmit(e: FormEvent): Promise<void> {
    e.preventDefault();
    setSaving(true);
    setErrors({});
    setFormError(null);
    const res = await apiRequest(`/api/surveys/${surveyId}/respond`, 'POST', {
      answers: questions.map((q) => {
        const a = get(q.id);
        return {
          question_id: q.id,
          value_number: a.value_number,
          value_text: a.value_text.trim() || null,
          value_options: a.value_options.length ? a.value_options : null,
        };
      }),
    });
    setSaving(false);
    if (!res.success) {
      setFormError(res.error);
      setErrors(res.details ?? {});
      return;
    }
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" data-tour="survey-answer-form">
      {formError && <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{formError}</div>}
      {questions.map((q, i) => {
        const a = get(q.id);
        const err = errors[`q${q.id}`];
        return (
          <fieldset key={q.id} className={`card p-5 ${err ? 'border-red-300' : ''}`}>
            <legend className="sr-only">{q.text}</legend>
            <p className="mb-3 font-medium text-slate-800">
              {i + 1}. {q.text}
              {q.required && <span className="text-red-500"> *</span>}
            </p>
            {q.question_type === 'enps' && (
              <div>
                <div className="flex flex-wrap gap-1.5">
                  {Array.from({ length: 11 }, (_, n) => (
                    <button
                      key={n}
                      type="button"
                      aria-pressed={a.value_number === n}
                      onClick={() => set(q.id, { value_number: n })}
                      className={`h-10 w-10 rounded-md border text-sm font-medium transition ${
                        a.value_number === n
                          ? n >= 9
                            ? 'border-emerald-600 bg-emerald-600 text-white'
                            : n >= 7
                              ? 'border-amber-500 bg-amber-500 text-white'
                              : 'border-red-500 bg-red-500 text-white'
                          : 'border-slate-300 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
                <div className="mt-1 flex justify-between text-xs text-slate-400" style={{ maxWidth: 11 * 46 }}>
                  <span>Hoàn toàn không</span>
                  <span>Chắc chắn có</span>
                </div>
              </div>
            )}
            {q.question_type === 'rating_5' && (
              <div className="flex gap-1" role="radiogroup">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    role="radio"
                    aria-checked={a.value_number === n}
                    aria-label={`${n} sao`}
                    onClick={() => set(q.id, { value_number: n })}
                    className={`text-3xl leading-none transition ${a.value_number !== null && n <= a.value_number ? 'text-amber-400' : 'text-slate-300 hover:text-amber-200'}`}
                  >
                    ★
                  </button>
                ))}
              </div>
            )}
            {(q.question_type === 'single_choice' || q.question_type === 'multi_choice') && (
              <div className="space-y-2">
                {(q.options ?? []).map((o) => {
                  const checked = a.value_options.includes(o);
                  return (
                    <label key={o} className="flex items-center gap-2 text-sm text-slate-700">
                      <input
                        type={q.question_type === 'single_choice' ? 'radio' : 'checkbox'}
                        name={`q${q.id}`}
                        className="h-4 w-4 border-slate-300"
                        checked={checked}
                        onChange={(e) =>
                          set(q.id, {
                            value_options:
                              q.question_type === 'single_choice' ? [o] : e.target.checked ? [...a.value_options, o] : a.value_options.filter((x) => x !== o),
                          })
                        }
                      />
                      {o}
                    </label>
                  );
                })}
              </div>
            )}
            {q.question_type === 'text' && (
              <textarea className="input" rows={3} value={a.value_text} onChange={(e) => set(q.id, { value_text: e.target.value })} placeholder="Câu trả lời của bạn" />
            )}
            {err?.map((m) => (
              <p key={m} className="mt-2 text-xs text-red-600">
                {m}
              </p>
            ))}
          </fieldset>
        );
      })}
      <button type="submit" disabled={saving} className="w-full rounded-md bg-brand-600 py-2.5 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60">
        {saving ? 'Đang gửi...' : 'Gửi câu trả lời'}
      </button>
    </form>
  );
}
