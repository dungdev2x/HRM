'use client';

import { Menu, MenuButton, MenuItem, MenuItems, MenuSeparator } from '@headlessui/react';
import Link from 'next/link';
import { useState } from 'react';
import { useT } from '@/components/providers/UiPrefsProvider';
import { useApiAction, type ApiActionConfig } from './ActionButton';
import { ModalFormDialog, type ModalFormContentProps } from './ModalForm';

/** Bieu tuong cho muc menu */
const ICONS = {
  edit: 'M4 20h4L18.5 9.5a2.1 2.1 0 0 0-3-3L5 17v3z M13.5 6.5l3 3',
  delete: 'M4 7h16 M10 11v6 M14 11v6 M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12 M9 7V4h6v3',
  view: 'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  pin: 'M12 17v5 M9 3h6l-1 6 3 3H7l3-3-1-6z',
  copy: 'M8 8h12v12H8z M4 16V4h12',
  send: 'M22 2 11 13 M22 2l-7 20-4-9-9-4 20-7z',
  check: 'M20 6 9 17l-5-5',
  close: 'M18 6 6 18 M6 6l12 12',
  refresh: 'M3 12a9 9 0 1 0 3-6.7 M3 4v5h5',
  download: 'M12 3v12 M7 10l5 5 5-5 M5 21h14',
  play: 'M6 4l14 8-14 8z',
  pause: 'M7 4h4v16H7z M13 4h4v16h-4z',
  user: 'M20 21a8 8 0 1 0-16 0 M12 13a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
} as const;
export type ActionIcon = keyof typeof ICONS;

interface BaseItem {
  label: string;
  icon?: ActionIcon;
  /** To mau do (thao tac nguy hiem) */
  danger?: boolean;
  disabled?: boolean;
}

/** Cac loai muc trong menu thao tac (deu la du lieu thuan, dung duoc tu Server Component) */
export type ActionMenuItem =
  | (BaseItem & { kind: 'link'; href: string; external?: boolean })
  | (BaseItem & { kind: 'action' } & ApiActionConfig)
  | (Partial<BaseItem> & { kind: 'delete'; endpoint: string; redirectTo?: string; confirmMessage?: string; confirmTitle?: string })
  | (BaseItem & { kind: 'modal'; form: ModalFormContentProps })
  | { kind: 'separator' };

export interface ActionMenuProps {
  /** Muc false / null / undefined bi bo qua (tien viet dieu kien quyen) */
  items: (ActionMenuItem | false | null | undefined)[];
  /** icon: nut "..." gon cho dong bang / the; button: nut "Thao tac" cho tieu de trang */
  variant?: 'icon' | 'button';
  label?: string;
}

function Svg({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4 shrink-0" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

const ITEM_CLASS =
  'flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm transition data-disabled:cursor-not-allowed data-disabled:opacity-45';

/**
 * Menu thao tac (Sua, Xoa, ...) gom vao 1 nut, tranh de lo nhieu nut tren moi dong.
 * "Xoa" va cac muc danger luon hien chu mau do, co hop xac nhan truoc khi thuc hien.
 */
export function ActionMenu({ items, variant = 'icon', label }: ActionMenuProps) {
  const t = useT();
  const { run, loading } = useApiAction();
  const [modal, setModal] = useState<ModalFormContentProps | null>(null);
  const list = items.filter((x): x is ActionMenuItem => Boolean(x));
  // Bo vach ngan o dau / cuoi / lien tiep
  const clean = list.filter((x, i) => x.kind !== 'separator' || (i > 0 && i < list.length - 1 && list[i - 1].kind !== 'separator'));
  if (clean.length === 0) return null;

  const text = label ?? t('common.more_actions');

  return (
    <>
      <Menu as="div" className="relative inline-block text-left">
        {variant === 'icon' ? (
          <MenuButton
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:outline-none data-open:bg-slate-100 data-open:text-slate-800"
            aria-label={text}
            title={text}
            disabled={loading}
          >
            <svg viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5" aria-hidden="true">
              <circle cx="5" cy="12" r="1.8" />
              <circle cx="12" cy="12" r="1.8" />
              <circle cx="19" cy="12" r="1.8" />
            </svg>
          </MenuButton>
        ) : (
          <MenuButton
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 shadow-xs transition hover:bg-slate-50 data-open:bg-slate-50"
            disabled={loading}
          >
            {loading ? '...' : text}
            <svg viewBox="0 0 20 20" fill="currentColor" className="h-4 w-4 text-slate-400" aria-hidden="true">
              <path fillRule="evenodd" d="M5.2 7.2a.75.75 0 0 1 1.06 0L10 10.94l3.74-3.74a.75.75 0 1 1 1.06 1.06l-4.27 4.27a.75.75 0 0 1-1.06 0L5.2 8.26a.75.75 0 0 1 0-1.06z" clipRule="evenodd" />
            </svg>
          </MenuButton>
        )}
        <MenuItems
          anchor="bottom end"
          transition
          className="z-50 min-w-48 rounded-xl border border-slate-200 bg-white p-1 shadow-lg [--anchor-gap:4px] focus:outline-none data-closed:scale-95 data-closed:opacity-0 transition duration-100 ease-out"
        >
          {clean.map((item, i) => {
            if (item.kind === 'separator') return <MenuSeparator key={`sep-${i}`} className="my-1 h-px bg-slate-100" />;
            if (item.kind === 'delete') {
              return (
                <MenuItem key={`del-${i}`} disabled={item.disabled}>
                  <button
                    type="button"
                    onClick={() =>
                      void run({
                        endpoint: item.endpoint,
                        method: 'DELETE',
                        redirectTo: item.redirectTo,
                        confirmTitle: item.confirmTitle,
                        confirmMessage: item.confirmMessage ?? t('common.confirm_delete'),
                      })
                    }
                    className={`${ITEM_CLASS} text-red-600 data-focus:bg-red-50`}
                  >
                    <Svg d={ICONS[item.icon ?? 'delete']} />
                    {item.label ?? t('common.delete')}
                  </button>
                </MenuItem>
              );
            }
            const color = item.danger ? 'text-red-600 data-focus:bg-red-50' : 'text-slate-700 data-focus:bg-slate-100';
            const icon = item.icon ? <Svg d={ICONS[item.icon]} /> : <span className="w-4" aria-hidden="true" />;
            if (item.kind === 'link') {
              return (
                <MenuItem key={`link-${i}`} disabled={item.disabled}>
                  {item.external ? (
                    <a href={item.href} target="_blank" rel="noreferrer" className={`${ITEM_CLASS} ${color}`}>
                      {icon}
                      {item.label}
                    </a>
                  ) : (
                    <Link href={item.href} className={`${ITEM_CLASS} ${color}`}>
                      {icon}
                      {item.label}
                    </Link>
                  )}
                </MenuItem>
              );
            }
            if (item.kind === 'modal') {
              return (
                <MenuItem key={`modal-${i}`} disabled={item.disabled}>
                  <button type="button" onClick={() => setModal(item.form)} className={`${ITEM_CLASS} ${color}`}>
                    {icon}
                    {item.label}
                  </button>
                </MenuItem>
              );
            }
            const { kind: _k, label: itemLabel, icon: _i, danger, disabled, ...cfg } = item;
            void _k;
            void _i;
            return (
              <MenuItem key={`act-${i}`} disabled={disabled}>
                <button type="button" onClick={() => void run({ tone: danger ? 'danger' : undefined, ...cfg }, itemLabel)} className={`${ITEM_CLASS} ${color}`}>
                  {icon}
                  {itemLabel}
                </button>
              </MenuItem>
            );
          })}
        </MenuItems>
      </Menu>
      {modal && <ModalFormDialog open onClose={() => setModal(null)} {...modal} />}
    </>
  );
}
