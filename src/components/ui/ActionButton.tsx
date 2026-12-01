'use client';

import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { apiRequest, type HttpMethod } from '@/lib/client-api';
import { useT } from '@/components/providers/UiPrefsProvider';
import { buttonClass, type ButtonSize, type ButtonVariant } from './Button';

export interface ActionButtonProps {
  endpoint: string;
  method?: HttpMethod;
  body?: Record<string, unknown>;
  children: ReactNode;
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Hoi xac nhan truoc khi goi */
  confirmMessage?: string;
  /** Hien prompt nhap text, gia tri gui trong body[promptField] */
  promptMessage?: string;
  promptField?: string;
  promptRequired?: boolean;
  /** Chuyen trang sau khi thanh cong (mac dinh: refresh trang hien tai) */
  redirectTo?: string;
}

/** Nut goi API 1 cham (xoa, duyet, cham cong...) */
export function ActionButton({
  endpoint,
  method = 'POST',
  body,
  children,
  variant = 'secondary',
  size = 'sm',
  confirmMessage,
  promptMessage,
  promptField = 'reason',
  promptRequired = false,
  redirectTo,
}: ActionButtonProps) {
  const router = useRouter();
  const t = useT();
  const [loading, setLoading] = useState(false);

  async function onClick() {
    if (confirmMessage && !window.confirm(confirmMessage)) return;
    const payload: Record<string, unknown> = { ...body };
    if (promptMessage) {
      const input = window.prompt(promptMessage);
      if (input === null) return;
      if (promptRequired && !input.trim()) {
        window.alert(t('common.enter_content'));
        return;
      }
      payload[promptField] = input.trim() || null;
    }
    setLoading(true);
    const res = await apiRequest(endpoint, method, method === 'GET' ? undefined : payload);
    setLoading(false);
    if (!res.success) {
      window.alert(res.error);
      return;
    }
    if (redirectTo) router.push(redirectTo);
    router.refresh();
  }

  return (
    <button type="button" onClick={onClick} disabled={loading} className={buttonClass(variant, size)}>
      {loading ? '...' : children}
    </button>
  );
}

/** Nut xoa co xac nhan */
export function DeleteButton({ endpoint, redirectTo, label }: { endpoint: string; redirectTo?: string; label?: string }) {
  const t = useT();
  return (
    <ActionButton endpoint={endpoint} method="DELETE" variant="danger" confirmMessage={t('common.confirm_delete')} redirectTo={redirectTo}>
      {label ?? t('common.delete')}
    </ActionButton>
  );
}

/** Cap nut Duyet / Tu choi, gui { decision, reject_reason } */
export function ApprovalButtons({ endpoint }: { endpoint: string }) {
  const t = useT();
  return (
    <div className="flex gap-1">
      <ActionButton endpoint={endpoint} body={{ decision: 'approved' }} variant="success" confirmMessage={t('common.confirm_approve')}>
        {t('common.approve')}
      </ActionButton>
      <ActionButton
        endpoint={endpoint}
        body={{ decision: 'rejected' }}
        variant="danger"
        promptMessage={t('common.reject_reason')}
        promptField="reject_reason"
        promptRequired
      >
        {t('common.reject')}
      </ActionButton>
    </div>
  );
}
