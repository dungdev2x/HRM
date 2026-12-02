'use client';

import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { useFeedback } from '@/components/feedback/ConfirmProvider';
import { apiRequest } from '@/lib/client-api';
import { ALL_PERMISSION_KEYS, PermissionGrid } from './PermissionGrid';

export interface PermissionMatrixProps {
  roleId: number;
  /** Quyen hien tai dang 'module:action' */
  initial: string[];
  /** Khong cho sua (nguoi xem khong co quyen quan ly) */
  readOnly: boolean;
  /** Vai tro he thong: hien nut khoi phuc mac dinh */
  isSystem: boolean;
  /** Vai tro admin: luon toan quyen */
  isSuperAdmin: boolean;
}

/** Bang phan quyen cua 1 vai tro co san: sua va luu qua API */
export function PermissionMatrix({ roleId, initial, readOnly, isSystem, isSuperAdmin }: PermissionMatrixProps) {
  const router = useRouter();
  const { confirm } = useFeedback();
  const [selected, setSelected] = useState<Set<string>>(() => new Set(isSuperAdmin ? ALL_PERMISSION_KEYS : initial));
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);

  const initialSet = useMemo(() => new Set(initial), [initial]);
  const dirty = !isSuperAdmin && (selected.size !== initialSet.size || [...selected].some((k) => !initialSet.has(k)));

  function change(next: Set<string>): void {
    setSelected(next);
    setMessage(null);
  }

  async function save(): Promise<void> {
    setSaving(true);
    const res = await apiRequest(`/api/roles/${roleId}/permissions`, 'PUT', { permissions: [...selected] });
    setSaving(false);
    if (!res.success) {
      setMessage({ type: 'error', text: res.error });
      return;
    }
    setMessage({ type: 'ok', text: 'Đã lưu phân quyền. Có hiệu lực ngay cho mọi người dùng thuộc vai trò này.' });
    router.refresh();
  }

  async function resetDefaults(): Promise<void> {
    if (
      !(await confirm({
        title: 'Khôi phục quyền mặc định',
        description: 'Toàn bộ quyền của vai trò sẽ được đưa về cấu hình mặc định; các thay đổi trước đó sẽ bị ghi đè.',
        confirmLabel: 'Khôi phục',
        tone: 'warning',
      }))
    )
      return;
    setSaving(true);
    const res = await apiRequest<{ id: number; permissions: string[] }>(`/api/roles/${roleId}/permissions`, 'DELETE');
    setSaving(false);
    if (!res.success) {
      setMessage({ type: 'error', text: res.error });
      return;
    }
    setSelected(new Set(res.data.permissions));
    setMessage({ type: 'ok', text: 'Đã khôi phục quyền mặc định.' });
    router.refresh();
  }

  return (
    <div>
      {isSuperAdmin && (
        <div className="mx-5 mt-4 rounded-md border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-800">
          Vai trò <strong>Quản trị hệ thống</strong> luôn có toàn quyền và không thể bị giới hạn, để tránh khóa mất quyền quản trị.
        </div>
      )}
      <PermissionGrid selected={selected} onChange={change} disabled={readOnly || isSuperAdmin || saving} />

      <div className="flex flex-wrap items-center gap-3 border-t border-slate-200 px-5 py-3">
        {!readOnly && !isSuperAdmin && (
          <>
            <button
              type="button"
              onClick={save}
              disabled={!dirty || saving}
              className="rounded-md bg-brand-600 px-5 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50"
            >
              {saving ? 'Đang lưu...' : 'Lưu phân quyền'}
            </button>
            {dirty && (
              <button
                type="button"
                onClick={() => change(new Set(initial))}
                className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm text-slate-600 hover:bg-slate-50"
              >
                Hoàn tác
              </button>
            )}
            {isSystem && (
              <button type="button" onClick={resetDefaults} className="ml-auto text-sm text-slate-500 hover:text-brand-700">
                Khôi phục mặc định
              </button>
            )}
          </>
        )}
        <span className="text-xs text-slate-500">
          Đã chọn {selected.size}/{ALL_PERMISSION_KEYS.length} quyền
          {dirty && <strong className="ml-2 text-amber-600">· Có thay đổi chưa lưu</strong>}
        </span>
        {message && <span className={`text-sm ${message.type === 'ok' ? 'text-emerald-700' : 'text-red-600'}`}>{message.text}</span>}
      </div>
    </div>
  );
}
