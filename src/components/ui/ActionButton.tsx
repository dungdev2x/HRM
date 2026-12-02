'use client';

import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { useFeedback, type ConfirmTone } from '@/components/feedback/ConfirmProvider';
import { useT } from '@/components/providers/UiPrefsProvider';
import { apiRequest, type HttpMethod } from '@/lib/client-api';
import { buttonClass, type ButtonSize, type ButtonVariant } from './Button';

/** Cau hinh goi 1 API (dung chung cho nut va muc trong menu thao tac) */
export interface ApiActionConfig {
  endpoint: string;
  method?: HttpMethod;
  body?: Record<string, unknown>;
  /** Noi dung hop xac nhan truoc khi goi (mo ta) */
  confirmMessage?: string;
  /** Tieu de hop xac nhan (mac dinh theo loai thao tac) */
  confirmTitle?: string;
  /** Nhan nut dong y trong hop xac nhan */
  confirmLabel?: string;
  /** Sac thai hop xac nhan (mac dinh: danger khi xoa / variant danger) */
  tone?: ConfirmTone;
  /** Hop nhap noi dung (vd ly do), gia tri gui trong body[promptField] */
  promptMessage?: string;
  promptTitle?: string;
  promptField?: string;
  promptRequired?: boolean;
  /** Chuyen trang sau khi thanh cong (mac dinh: tai lai du lieu trang hien tai) */
  redirectTo?: string;
  /** Hien thong bao thanh cong (mac dinh: co, dung message tu API) */
  successToast?: boolean;
}

export interface ActionButtonProps extends ApiActionConfig {
  children: ReactNode;
  variant?: ButtonVariant;
  size?: ButtonSize;
}

/** Hook chay 1 thao tac API kem xac nhan / nhap ly do / thong bao ket qua */
export function useApiAction() {
  const router = useRouter();
  const t = useT();
  const { confirm, prompt, toast } = useFeedback();
  const [loading, setLoading] = useState(false);

  async function run(cfg: ApiActionConfig, label?: string): Promise<boolean> {
    const method = cfg.method ?? 'POST';
    const tone: ConfirmTone = cfg.tone ?? (method === 'DELETE' ? 'danger' : 'primary');
    const payload: Record<string, unknown> = { ...cfg.body };

    if (cfg.promptMessage) {
      const input = await prompt({
        title: cfg.promptTitle ?? label ?? t('confirm.action_title'),
        description: cfg.confirmMessage,
        label: cfg.promptMessage,
        required: cfg.promptRequired,
        tone,
        confirmLabel: cfg.confirmLabel ?? label,
      });
      if (input === null) return false;
      payload[cfg.promptField ?? 'reason'] = input || null;
    } else if (cfg.confirmMessage || method === 'DELETE') {
      const ok = await confirm({
        title: cfg.confirmTitle ?? (method === 'DELETE' ? t('confirm.delete_title') : t('confirm.action_title')),
        description: cfg.confirmMessage ?? t('common.confirm_delete'),
        confirmLabel: cfg.confirmLabel ?? (method === 'DELETE' ? t('common.delete') : (label ?? t('confirm.continue'))),
        tone,
      });
      if (!ok) return false;
    }

    setLoading(true);
    const res = await apiRequest(cfg.endpoint, method, method === 'GET' ? undefined : payload);
    setLoading(false);
    if (!res.success) {
      toast(res.error, 'error');
      return false;
    }
    if (cfg.successToast !== false) toast(res.message ?? t('confirm.done'), 'success');
    if (cfg.redirectTo) router.push(cfg.redirectTo);
    router.refresh();
    return true;
  }

  return { run, loading };
}

/** Nut goi API 1 cham (duyet, gui lai, cham cong...) */
export function ActionButton({ children, variant = 'secondary', size = 'sm', ...cfg }: ActionButtonProps) {
  const { run, loading } = useApiAction();
  const label = typeof children === 'string' ? children : undefined;
  return (
    <button
      type="button"
      onClick={() => void run({ tone: variant === 'danger' ? 'danger' : variant === 'success' ? 'success' : undefined, ...cfg }, label)}
      disabled={loading}
      className={buttonClass(variant, size)}
    >
      {loading ? '...' : children}
    </button>
  );
}

/** Nut xoa co hop xac nhan */
export function DeleteButton({
  endpoint,
  redirectTo,
  label,
  confirmMessage,
}: {
  endpoint: string;
  redirectTo?: string;
  label?: string;
  confirmMessage?: string;
}) {
  const t = useT();
  return (
    <ActionButton endpoint={endpoint} method="DELETE" variant="danger" confirmMessage={confirmMessage ?? t('common.confirm_delete')} redirectTo={redirectTo}>
      {label ?? t('common.delete')}
    </ActionButton>
  );
}

/** Cap nut Duyet / Tu choi, gui { decision, reject_reason } */
export function ApprovalButtons({ endpoint }: { endpoint: string }) {
  const t = useT();
  return (
    <div className="flex gap-1">
      <ActionButton
        endpoint={endpoint}
        body={{ decision: 'approved' }}
        variant="success"
        confirmTitle={t('confirm.approve_title')}
        confirmMessage={t('confirm.approve_desc')}
        confirmLabel={t('common.approve')}
      >
        {t('common.approve')}
      </ActionButton>
      <ActionButton
        endpoint={endpoint}
        body={{ decision: 'rejected' }}
        variant="danger"
        promptTitle={t('confirm.reject_title')}
        confirmMessage={t('confirm.reject_desc')}
        promptMessage={t('common.reject_reason')}
        promptField="reject_reason"
        promptRequired
        confirmLabel={t('common.reject')}
      >
        {t('common.reject')}
      </ActionButton>
    </div>
  );
}
