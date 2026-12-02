'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { findActiveTab, type NavGroup, type NavTab } from './navigation';

/**
 * Thanh tab cua section hien tai (vd Chấm công: Chấm công | Bảng công tháng | ...).
 * Chi hien tren chinh cac trang tab (trang danh sach), khong hien o trang chi tiet / them / sua
 * vi cac trang do da co breadcrumb.
 */
export function SectionTabs({ groups }: { groups: NavGroup[] }) {
  const pathname = usePathname();
  const found = findActiveTab(groups, pathname);
  if (!found || found.section.tabs.length < 2 || found.tab.href !== pathname) return null;
  return <TabStrip label={found.section.label} tabs={found.section.tabs} activeHref={found.tab.href} />;
}

/**
 * Dai tab: an thanh cuon ngang, khi tab tran khung thi hien nut mui ten trai / phai (kem lop mo dan o mep).
 * Tab dang chon tu cuon vao vung nhin thay khi mo trang.
 */
function TabStrip({ label, tabs, activeHref }: { label: string; tabs: NavTab[]; activeHref: string }) {
  const scroller = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ left: false, right: false });

  const update = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    setEdges({ left: el.scrollLeft > 1, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 1 });
  }, []);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    el.querySelector<HTMLElement>('[aria-current="page"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    el.addEventListener('scroll', update, { passive: true });
    return () => {
      ro.disconnect();
      el.removeEventListener('scroll', update);
    };
  }, [activeHref, update]);

  function page(dir: -1 | 1): void {
    const el = scroller.current;
    if (el) el.scrollBy({ left: dir * Math.max(160, el.clientWidth * 0.7), behavior: 'smooth' });
  }

  return (
    // Duong ke day ve bang inset shadow thay vi margin am de tab dang chon khong tran xuong
    <nav aria-label={label} data-tour="section-tabs" className="mb-5 flex items-end gap-4 shadow-[inset_0_-1px_0_0_var(--color-slate-200)]">
      <span className="shrink-0 pb-2.5 text-xs font-semibold tracking-wide text-slate-400 uppercase">{label}</span>
      <div className="relative min-w-0 flex-1">
        <div ref={scroller} className="flex gap-1 overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {tabs.map((t) => {
            const isActive = t.href === activeHref;
            return (
              <Link
                key={t.href}
                href={t.href}
                aria-current={isActive ? 'page' : undefined}
                className={`shrink-0 border-b-2 px-3 pb-2.5 text-sm font-medium whitespace-nowrap ${
                  isActive ? 'border-brand-600 text-brand-700' : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700'
                }`}
              >
                {t.label}
              </Link>
            );
          })}
        </div>
        {edges.left && <ArrowButton side="left" onClick={() => page(-1)} />}
        {edges.right && <ArrowButton side="right" onClick={() => page(1)} />}
      </div>
    </nav>
  );
}

function ArrowButton({ side, onClick }: { side: 'left' | 'right'; onClick: () => void }) {
  const left = side === 'left';
  return (
    <div
      className={`pointer-events-none absolute inset-y-0 flex items-start ${left ? 'left-0 bg-gradient-to-r pr-8' : 'right-0 justify-end bg-gradient-to-l pl-8'} from-[var(--color-slate-50)] from-55% to-transparent`}
    >
      <button
        type="button"
        onClick={onClick}
        aria-label={left ? 'Tab trước' : 'Tab tiếp theo'}
        className="pointer-events-auto -mt-0.5 flex h-7 w-7 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-sm transition hover:border-slate-300 hover:text-slate-900"
      >
        <svg viewBox="0 0 20 20" fill="currentColor" className="h-4 w-4" aria-hidden="true">
          {left ? (
            <path fillRule="evenodd" d="M12.79 5.23a.75.75 0 0 1-.02 1.06L8.832 10l3.938 3.71a.75.75 0 1 1-1.04 1.08l-4.5-4.25a.75.75 0 0 1 0-1.08l4.5-4.25a.75.75 0 0 1 1.06.02Z" clipRule="evenodd" />
          ) : (
            <path fillRule="evenodd" d="M7.21 14.77a.75.75 0 0 1 .02-1.06L11.168 10 7.23 6.29a.75.75 0 1 1 1.04-1.08l4.5 4.25a.75.75 0 0 1 0 1.08l-4.5 4.25a.75.75 0 0 1-1.06-.02Z" clipRule="evenodd" />
          )}
        </svg>
      </button>
    </div>
  );
}
