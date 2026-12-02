'use client';

import { Dialog, DialogBackdrop, DialogPanel, DialogTitle } from '@headlessui/react';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useT } from '@/components/providers/UiPrefsProvider';

/* ------------------------------------------------------------------ */
/* Kieu                                                                */
/* ------------------------------------------------------------------ */

export type ConfirmTone = 'danger' | 'warning' | 'success' | 'primary';

export interface ConfirmOptions {
  title: string;
  description?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: ConfirmTone;
}

export interface PromptOptions extends ConfirmOptions {
  /** Nhan o nhap */
  label?: string;
  placeholder?: string;
  required?: boolean;
  defaultValue?: string;
  /** O nhap nhieu dong (mac dinh: co) */
  multiline?: boolean;
}

export type ToastType = 'success' | 'error' | 'info';

interface FeedbackApi {
  /** Hop xac nhan; tra ve true neu nguoi dung dong y */
  confirm: (opts: ConfirmOptions) => Promise<boolean>;
  /** Hop nhap noi dung; tra ve chuoi (da cat khoang trang) hoac null neu huy */
  prompt: (opts: PromptOptions) => Promise<string | null>;
  /** Thong bao nho goc man hinh */
  toast: (message: string, type?: ToastType) => void;
}

const FeedbackContext = createContext<FeedbackApi | null>(null);

/** Dung trong Client Component: const { confirm, prompt, toast } = useFeedback() */
export function useFeedback(): FeedbackApi {
  const ctx = useContext(FeedbackContext);
  if (ctx) return ctx;
  // Du phong khi chua boc provider (khong nen xay ra)
  return {
    confirm: async (o) => window.confirm(`${o.title}${typeof o.description === 'string' ? `\n\n${o.description}` : ''}`),
    prompt: async (o) => window.prompt(o.label ?? o.title, o.defaultValue ?? ''),
    toast: (m) => window.alert(m),
  };
}

/* ------------------------------------------------------------------ */
/* Giao dien                                                           */
/* ------------------------------------------------------------------ */

const TONE: Record<ConfirmTone, { icon: string; iconBox: string; button: string }> = {
  danger: {
    icon: 'M12 9v4m0 4h.01M10.3 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.7 3.86a2 2 0 0 0-3.4 0z',
    iconBox: 'bg-red-50 text-red-600',
    button: 'bg-red-600 hover:bg-red-700 focus-visible:ring-red-200',
  },
  warning: {
    icon: 'M12 9v4m0 4h.01M10.3 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.7 3.86a2 2 0 0 0-3.4 0z',
    iconBox: 'bg-amber-50 text-amber-600',
    button: 'bg-amber-500 hover:bg-amber-600 focus-visible:ring-amber-200',
  },
  success: {
    icon: 'M20 6 9 17l-5-5',
    iconBox: 'bg-emerald-50 text-emerald-600',
    button: 'bg-emerald-600 hover:bg-emerald-700 focus-visible:ring-emerald-200',
  },
  primary: {
    icon: 'M12 16v-4m0-4h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0z',
    iconBox: 'bg-brand-50 text-brand-700',
    button: 'bg-brand-600 hover:bg-brand-700 focus-visible:ring-brand-100',
  },
};

type Pending =
  | { kind: 'confirm'; opts: ConfirmOptions; resolve: (v: boolean) => void }
  | { kind: 'prompt'; opts: PromptOptions; resolve: (v: string | null) => void };

interface ToastItem {
  id: number;
  type: ToastType;
  message: string;
}

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const t = useT();
  const [pending, setPending] = useState<Pending | null>(null);
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const seq = useRef(0);

  const confirm = useCallback(
    (opts: ConfirmOptions) =>
      new Promise<boolean>((resolve) => {
        setPending({ kind: 'confirm', opts, resolve });
        setOpen(true);
      }),
    [],
  );
  const prompt = useCallback(
    (opts: PromptOptions) =>
      new Promise<string | null>((resolve) => {
        setValue(opts.defaultValue ?? '');
        setError(null);
        setPending({ kind: 'prompt', opts, resolve });
        setOpen(true);
      }),
    [],
  );
  const toast = useCallback((message: string, type: ToastType = 'info') => {
    const id = ++seq.current;
    setToasts((list) => [...list.slice(-3), { id, type, message }]);
    window.setTimeout(() => setToasts((list) => list.filter((x) => x.id !== id)), type === 'error' ? 6000 : 3500);
  }, []);

  /** Dong hop thoai va tra ket qua */
  function finish(ok: boolean): void {
    if (!pending) return;
    if (pending.kind === 'confirm') pending.resolve(ok);
    else {
      if (ok && pending.opts.required && !value.trim()) {
        setError(t('common.enter_content'));
        return;
      }
      pending.resolve(ok ? value.trim() : null);
    }
    setOpen(false);
  }

  // Xoa noi dung sau khi hieu ung dong ket thuc
  useEffect(() => {
    if (open) return;
    const timer = window.setTimeout(() => setPending(null), 200);
    return () => window.clearTimeout(timer);
  }, [open]);

  const api = useMemo<FeedbackApi>(() => ({ confirm, prompt, toast }), [confirm, prompt, toast]);
  const opts = pending?.opts;
  const tone = TONE[opts?.tone ?? 'primary'];

  function submit(e: FormEvent): void {
    e.preventDefault();
    finish(true);
  }

  return (
    <FeedbackContext.Provider value={api}>
      {children}

      <Dialog open={open} onClose={() => finish(false)} className="relative z-[80]">
        <DialogBackdrop transition className="fixed inset-0 bg-slate-900/45 backdrop-blur-[2px] transition-opacity duration-150 data-closed:opacity-0" />
        <div className="fixed inset-0 flex items-center justify-center p-4">
          <DialogPanel
            transition
            className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-slate-900/5 transition duration-150 ease-out data-closed:scale-95 data-closed:opacity-0"
          >
            {opts && (
              <form onSubmit={submit}>
                <div className="flex gap-4 px-6 pt-6 pb-5">
                  <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${tone.iconBox}`} aria-hidden="true">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
                      <path d={tone.icon} />
                    </svg>
                  </span>
                  <div className="min-w-0 flex-1 pt-0.5">
                    <DialogTitle className="text-base font-semibold text-slate-900">{opts.title}</DialogTitle>
                    {opts.description && <div className="mt-1.5 text-sm leading-relaxed text-slate-600">{opts.description}</div>}
                    {pending?.kind === 'prompt' && (
                      <div className="mt-4">
                        {pending.opts.label && (
                          <label className="label" htmlFor="feedback-prompt">
                            {pending.opts.label}
                            {pending.opts.required && <span className="text-red-600"> *</span>}
                          </label>
                        )}
                        {pending.opts.multiline === false ? (
                          <input
                            id="feedback-prompt"
                            className="input"
                            value={value}
                            onChange={(e) => {
                              setValue(e.target.value);
                              setError(null);
                            }}
                            placeholder={pending.opts.placeholder}
                            autoFocus
                          />
                        ) : (
                          <textarea
                            id="feedback-prompt"
                            className="input min-h-24"
                            value={value}
                            onChange={(e) => {
                              setValue(e.target.value);
                              setError(null);
                            }}
                            placeholder={pending.opts.placeholder}
                            autoFocus
                          />
                        )}
                        {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex justify-end gap-2 border-t border-slate-100 bg-slate-50/70 px-6 py-3.5">
                  <button
                    type="button"
                    onClick={() => finish(false)}
                    autoFocus={pending?.kind === 'confirm' && opts.tone === 'danger'}
                    className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    {opts.cancelLabel ?? t('common.cancel')}
                  </button>
                  <button
                    type="submit"
                    autoFocus={pending?.kind === 'confirm' && opts.tone !== 'danger'}
                    className={`rounded-lg px-4 py-2 text-sm font-semibold text-white shadow-sm focus-visible:ring-4 focus-visible:outline-none ${tone.button}`}
                  >
                    {opts.confirmLabel ?? t('confirm.continue')}
                  </button>
                </div>
              </form>
            )}
          </DialogPanel>
        </div>
      </Dialog>

      {/* Thong bao nho */}
      <div className="pointer-events-none fixed right-4 bottom-4 z-[90] flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-2" aria-live="polite">
        {toasts.map((x) => (
          <div
            key={x.id}
            role={x.type === 'error' ? 'alert' : 'status'}
            className="pointer-events-auto flex items-start gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm shadow-lg"
          >
            <span
              className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white ${
                x.type === 'success' ? 'bg-emerald-500' : x.type === 'error' ? 'bg-red-500' : 'bg-brand-500'
              }`}
              aria-hidden="true"
            >
              {x.type === 'success' ? '✓' : x.type === 'error' ? '!' : 'i'}
            </span>
            <p className="flex-1 text-slate-700">{x.message}</p>
            <button
              type="button"
              onClick={() => setToasts((list) => list.filter((y) => y.id !== x.id))}
              className="text-slate-400 hover:text-slate-600"
              aria-label={t('common.close')}
            >
              ✕
            </button>
          </div>
        ))}
      </div>
    </FeedbackContext.Provider>
  );
}
