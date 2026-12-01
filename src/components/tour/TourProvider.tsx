'use client';

import { usePathname, useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { apiRequest } from '@/lib/client-api';
import type { TourStep, TourWithStatus } from '@/tours/types';

interface TourContextValue {
  tours: TourWithStatus[];
  start: (key: string) => void;
  activeKey: string | null;
}

const TourContext = createContext<TourContextValue>({ tours: [], start: () => undefined, activeKey: null });

export function useTours(): TourContextValue {
  return useContext(TourContext);
}

interface Rect {
  top: number;
  left: number;
  width: number;
  height: number;
}

const PAD = 6;
const POPOVER_W = 340;
const WAIT_MS = 4000;

function selectorOf(target: string): string {
  return /^[#.[]/.test(target) ? target : `[data-tour="${target}"]`;
}

/** Tim phan tu hien thi dau tien khop target */
function findTarget(target: string): HTMLElement | null {
  const els = Array.from(document.querySelectorAll<HTMLElement>(selectorOf(target)));
  return els.find((el) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }) ?? null;
}

/**
 * Bo phat tour huong dan: lam noi bat phan tu (spotlight) + hop giai thich.
 * Tu chuyen trang theo step.path, cho phan tu xuat hien, luu tien do qua /api/tours/progress.
 */
export function TourProvider({ tours: initialTours, children }: { tours: TourWithStatus[]; children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [tours, setTours] = useState(initialTours);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);
  const [searching, setSearching] = useState(false);
  const elRef = useRef<HTMLElement | null>(null);

  const tour = tours.find((t) => t.key === activeKey) ?? null;
  const step: TourStep | null = tour ? (tour.steps[index] ?? null) : null;

  useEffect(() => setTours(initialTours), [initialTours]);

  const start = useCallback((key: string) => {
    setActiveKey(key);
    setIndex(0);
  }, []);

  const finish = useCallback(
    (status: 'completed' | 'dismissed') => {
      if (!tour) return;
      void apiRequest('/api/tours/progress', 'POST', { tour_key: tour.key, status, last_step: index });
      setTours((ts) => ts.map((t) => (t.key === tour.key ? { ...t, status } : t)));
      setActiveKey(null);
      setRect(null);
      elRef.current = null;
    },
    [tour, index],
  );

  // Chuyen trang neu buoc yeu cau
  useEffect(() => {
    if (step?.path && step.path !== pathname) router.push(step.path);
  }, [step, pathname, router]);

  // Tim phan tu muc tieu (cho toi da WAIT_MS), cuon toi va do vi tri
  useEffect(() => {
    if (!step) return;
    if (step.path && step.path !== pathname) {
      setRect(null);
      return;
    }
    elRef.current = null;
    setRect(null);
    if (!step.target) return;
    setSearching(true);
    const startedAt = Date.now();
    let timer: number | undefined;
    const tick = (): void => {
      const el = findTarget(step.target as string);
      if (el) {
        elRef.current = el;
        el.scrollIntoView({ block: 'center', behavior: 'smooth' });
        window.setTimeout(() => {
          const r = el.getBoundingClientRect();
          setRect({ top: r.top, left: r.left, width: r.width, height: r.height });
          setSearching(false);
        }, 250);
        return;
      }
      if (Date.now() - startedAt > WAIT_MS) {
        setSearching(false);
        return;
      }
      timer = window.setTimeout(tick, 120);
    };
    tick();
    return () => window.clearTimeout(timer);
  }, [step, pathname]);

  // Cap nhat vi tri khi cuon / doi kich thuoc
  useEffect(() => {
    if (!activeKey) return;
    const update = (): void => {
      const el = elRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      setRect({ top: r.top, left: r.left, width: r.width, height: r.height });
    };
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [activeKey]);

  const next = useCallback(() => {
    if (!tour) return;
    if (index >= tour.steps.length - 1) finish('completed');
    else setIndex((i) => i + 1);
  }, [tour, index, finish]);
  const prev = useCallback(() => setIndex((i) => Math.max(0, i - 1)), []);

  // Phim tat
  useEffect(() => {
    if (!activeKey) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') finish('dismissed');
      else if (e.key === 'ArrowRight') next();
      else if (e.key === 'ArrowLeft') prev();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeKey, finish, next, prev]);

  return (
    <TourContext.Provider value={{ tours, start, activeKey }}>
      {children}
      {tour && step && (
        <TourOverlay
          step={step}
          index={index}
          total={tour.steps.length}
          tourTitle={tour.title}
          rect={rect}
          loading={searching || (!!step.path && step.path !== pathname)}
          onNext={next}
          onPrev={prev}
          onClose={() => finish('dismissed')}
        />
      )}
    </TourContext.Provider>
  );
}

function TourOverlay({
  step,
  index,
  total,
  tourTitle,
  rect,
  loading,
  onNext,
  onPrev,
  onClose,
}: {
  step: TourStep;
  index: number;
  total: number;
  tourTitle: string;
  rect: Rect | null;
  loading: boolean;
  onNext: () => void;
  onPrev: () => void;
  onClose: () => void;
}) {
  const vw = typeof window === 'undefined' ? 1280 : window.innerWidth;
  const vh = typeof window === 'undefined' ? 800 : window.innerHeight;
  const width = Math.min(POPOVER_W, vw - 24);

  // Vi tri popover: uu tien theo placement, tu dong lat neu khong du cho
  let style: React.CSSProperties;
  if (!rect || step.placement === 'center') {
    style = { top: '50%', left: '50%', transform: 'translate(-50%, -50%)', width };
  } else {
    const spaceBelow = vh - (rect.top + rect.height);
    const placement =
      step.placement === 'right' && rect.left + rect.width + width + 24 < vw
        ? 'right'
        : step.placement === 'left' && rect.left > width + 24
          ? 'left'
          : step.placement === 'top' || spaceBelow < 220
            ? 'top'
            : 'bottom';
    const clampLeft = (x: number): number => Math.max(12, Math.min(x, vw - width - 12));
    if (placement === 'right') style = { top: Math.max(12, Math.min(rect.top, vh - 240)), left: rect.left + rect.width + PAD + 12, width };
    else if (placement === 'left') style = { top: Math.max(12, Math.min(rect.top, vh - 240)), left: rect.left - width - PAD - 12, width };
    else if (placement === 'top') style = { bottom: vh - rect.top + PAD + 12, left: clampLeft(rect.left), width };
    else style = { top: rect.top + rect.height + PAD + 12, left: clampLeft(rect.left), width };
  }

  return (
    <div className="fixed inset-0 z-[60]" role="dialog" aria-modal="true" aria-label={`Hướng dẫn: ${tourTitle}`}>
      {rect ? (
        <div
          className="pointer-events-none fixed rounded-lg ring-2 ring-brand-500 transition-all duration-200"
          style={{
            top: rect.top - PAD,
            left: rect.left - PAD,
            width: rect.width + PAD * 2,
            height: rect.height + PAD * 2,
            boxShadow: '0 0 0 9999px rgba(15, 23, 42, 0.55)',
          }}
        />
      ) : (
        <div className="fixed inset-0 bg-slate-900/55" />
      )}
      <div className="fixed rounded-xl border border-slate-200 bg-white p-5 shadow-2xl" style={style}>
        <p className="text-[11px] font-semibold tracking-wide text-brand-600 uppercase">
          {tourTitle} · {index + 1}/{total}
        </p>
        <h3 className="mt-1 text-base font-semibold text-slate-900">{step.title}</h3>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">{loading ? 'Đang mở trang...' : step.body}</p>
        <div className="mt-4 flex items-center gap-2">
          <button type="button" onClick={onClose} className="mr-auto text-sm text-slate-500 hover:text-slate-800">
            Bỏ qua
          </button>
          {index > 0 && (
            <button type="button" onClick={onPrev} className="rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50">
              Quay lại
            </button>
          )}
          <button
            type="button"
            onClick={onNext}
            autoFocus
            className="rounded-md bg-brand-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-brand-700"
          >
            {index === total - 1 ? 'Hoàn thành' : 'Tiếp'}
          </button>
        </div>
        <div className="mt-3 flex gap-1" aria-hidden="true">
          {Array.from({ length: total }, (_, i) => (
            <span key={i} className={`h-1 flex-1 rounded-full ${i <= index ? 'bg-brand-500' : 'bg-slate-200'}`} />
          ))}
        </div>
      </div>
    </div>
  );
}
