'use client';

import { useRouter } from 'next/navigation';
import { useTours } from '@/components/tour/TourProvider';
import { useFeedback } from '@/components/feedback/ConfirmProvider';
import { apiRequest } from '@/lib/client-api';

/** Danh sach tour tren trang Tro giup, kem nut bat dau */
export function HelpTourList() {
  const { tours, start } = useTours();
  const router = useRouter();
  const { confirm } = useFeedback();

  async function resetAll(): Promise<void> {
    if (
      !(await confirm({
        title: 'Đặt lại hướng dẫn',
        description: 'Tất cả hướng dẫn sẽ được đánh dấu là chưa xem và tự hiển thị lại khi bạn mở các trang tương ứng.',
        confirmLabel: 'Đặt lại',
      }))
    )
      return;
    await apiRequest('/api/tours/progress', 'DELETE');
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2">
        {tours.map((t, i) => (
          <div key={t.key} className="card flex flex-col p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-brand-600">
                  {i + 1}. {t.audience}
                </p>
                <h3 className="mt-0.5 text-base font-semibold text-slate-900">{t.title}</h3>
              </div>
              <span
                className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${
                  t.status === 'completed' ? 'bg-emerald-50 text-emerald-700' : 'bg-brand-50 text-brand-700'
                }`}
              >
                {t.status === 'completed' ? 'Đã xem' : 'Chưa xem'}
              </span>
            </div>
            <p className="mt-2 flex-1 text-sm text-slate-600">{t.description}</p>
            <ol className="mt-3 list-inside list-decimal space-y-0.5 text-xs text-slate-500">
              {t.steps.map((s) => (
                <li key={s.title}>{s.title}</li>
              ))}
            </ol>
            <button
              type="button"
              onClick={() => start(t.key)}
              className="mt-4 self-start rounded-md bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
            >
              {t.status === 'completed' ? 'Xem lại' : 'Bắt đầu'} ({t.stepCount} bước)
            </button>
          </div>
        ))}
      </div>
      <button type="button" onClick={resetAll} className="text-sm text-slate-500 hover:text-brand-700">
        Đặt lại: đánh dấu tất cả là chưa xem
      </button>
    </div>
  );
}
