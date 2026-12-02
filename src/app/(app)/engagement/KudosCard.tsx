'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ActionMenu } from '@/components/ui/ActionMenu';
import { apiRequest } from '@/lib/client-api';
import { formatDateTime } from '@/lib/format';
import { KUDOS_EMOJIS, KUDOS_TAG_ICONS, KUDOS_TAG_LABELS, type KudosWithNames } from '@/types/engagement';

/** The 1 loi cam on tren bang tin, kem nut tha cam xuc */
export function KudosCard({ kudos, canDelete }: { kudos: KudosWithNames; canDelete: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function react(emoji: string): Promise<void> {
    setBusy(true);
    await apiRequest(`/api/kudos/${kudos.id}/react`, 'POST', { emoji });
    setBusy(false);
    router.refresh();
  }

  const counts = new Map(kudos.reactions.map((r) => [r.emoji, r]));

  return (
    <article className="card p-5">
      <header className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
        <span className="font-semibold text-slate-900">{kudos.from_name}</span>
        <span className="text-slate-400">gửi lời cảm ơn tới</span>
        <span className="font-semibold text-brand-700">{kudos.to_name}</span>
        {kudos.to_department && <span className="text-xs text-slate-400">· {kudos.to_department}</span>}
        {!kudos.is_public && <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500 uppercase">Riêng tư</span>}
      </header>
      <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800">
        <span aria-hidden="true">{KUDOS_TAG_ICONS[kudos.value_tag]}</span>
        {KUDOS_TAG_LABELS[kudos.value_tag]}
      </p>
      <p className="mt-3 text-sm whitespace-pre-line text-slate-700">{kudos.message}</p>
      <footer className="mt-4 flex flex-wrap items-center gap-2">
        {KUDOS_EMOJIS.map((e) => {
          const r = counts.get(e);
          return (
            <button
              key={e}
              type="button"
              disabled={busy}
              onClick={() => react(e)}
              aria-pressed={r?.mine ?? false}
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-sm transition ${
                r?.mine ? 'border-brand-300 bg-brand-50 text-brand-700' : 'border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              <span>{e}</span>
              {r && r.count > 0 && <span className="text-xs tabular-nums">{r.count}</span>}
            </button>
          );
        })}
        <span className="ml-auto text-xs text-slate-400">{formatDateTime(kudos.created_at)}</span>
        {canDelete && (
          <ActionMenu
            items={[
              {
                kind: 'delete',
                endpoint: `/api/kudos/${kudos.id}`,
                confirmTitle: 'Xóa lời cảm ơn',
                confirmMessage: `Lời cảm ơn ${kudos.from_name} gửi tới ${kudos.to_name} sẽ bị gỡ khỏi bảng tin cùng các cảm xúc đã thả. Thao tác này không thể hoàn tác.`,
              },
            ]}
          />
        )}
      </footer>
    </article>
  );
}
