'use client';

import { Menu, MenuButton, MenuItem, MenuItems } from '@headlessui/react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Icon } from '@/components/layout/icons';
import { useTours } from './TourProvider';

const PROMPT_KEY = 'hrm_tour_prompt_dismissed';

/** Nut "?" tren thanh tren cung: danh sach tour + loi moi xem tour cho nguoi moi / vua doi vai tro */
export function TourMenu() {
  const { tours, start, activeKey } = useTours();
  const pending = tours.filter((t) => t.status === 'new');
  const [showPrompt, setShowPrompt] = useState(false);

  useEffect(() => {
    // Moi phien chi hoi 1 lan
    if (pending.length > 0 && !sessionStorage.getItem(PROMPT_KEY)) setShowPrompt(true);
  }, [pending.length]);

  function dismissPrompt(): void {
    sessionStorage.setItem(PROMPT_KEY, '1');
    setShowPrompt(false);
  }

  return (
    <>
      <Menu as="div" className="relative" data-tour="topbar-help">
        <MenuButton
          className="relative rounded-full p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800 data-open:bg-slate-100"
          aria-label="Trợ giúp và hướng dẫn"
          title="Hướng dẫn sử dụng"
        >
          <Icon name="question" className="h-6 w-6" />
          {pending.length > 0 && <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-brand-500 ring-2 ring-white" />}
        </MenuButton>
        <MenuItems
          anchor="bottom end"
          transition
          className="z-50 w-80 rounded-lg border border-slate-200 bg-white py-1 text-sm shadow-lg [--anchor-gap:6px] transition duration-100 ease-out focus:outline-none data-closed:scale-95 data-closed:opacity-0"
        >
          <p className="px-4 py-2 text-xs font-semibold tracking-wide text-slate-400 uppercase">Hướng dẫn sử dụng</p>
          {tours.map((t) => (
            <MenuItem key={t.key}>
              <button type="button" onClick={() => start(t.key)} className="flex w-full items-start gap-2 px-4 py-2 text-left data-focus:bg-slate-50">
                <span className={`mt-0.5 text-xs ${t.status === 'completed' ? 'text-emerald-600' : 'text-brand-500'}`}>
                  {t.status === 'completed' ? '✓' : '●'}
                </span>
                <span>
                  <span className="block font-medium text-slate-800">{t.title}</span>
                  <span className="block text-xs text-slate-500">
                    {t.stepCount} bước · {t.status === 'completed' ? 'đã xem' : 'chưa xem'}
                  </span>
                </span>
              </button>
            </MenuItem>
          ))}
          <div className="my-1 border-t border-slate-100" />
          <MenuItem>
            <Link href="/help" className="block px-4 py-2 text-brand-700 data-focus:bg-slate-50">
              Trang trợ giúp
            </Link>
          </MenuItem>
        </MenuItems>
      </Menu>

      {showPrompt && !activeKey && (
        <div className="fixed right-4 bottom-4 z-50 w-80 rounded-xl border border-slate-200 bg-white p-4 shadow-xl" role="status">
          <p className="font-semibold text-slate-900">Bạn mới dùng hệ thống hoặc vừa có vai trò mới?</p>
          <p className="mt-1 text-sm text-slate-600">
            Có {pending.length} hướng dẫn ngắn dành cho bạn, giải thích các luồng công việc chính.
          </p>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={() => {
                dismissPrompt();
                start(pending[0].key);
              }}
              className="rounded-md bg-brand-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-700"
            >
              Bắt đầu hướng dẫn
            </button>
            <button type="button" onClick={dismissPrompt} className="rounded-md px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-100">
              Để sau
            </button>
          </div>
        </div>
      )}
    </>
  );
}
