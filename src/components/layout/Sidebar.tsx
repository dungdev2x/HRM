'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { useUiPrefs } from '@/components/providers/UiPrefsProvider';
import { Icon } from './icons';
import { findActiveTab, type NavGroup } from './navigation';

export interface SidebarProps {
  groups: NavGroup[];
  /** Thu gon: chi hien icon (man hinh lon) */
  collapsed: boolean;
  /** Ngan keo tren man hinh nho dang mo */
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

interface TooltipState {
  label: string;
  top: number;
}

export function Sidebar({ groups, collapsed, mobileOpen, onCloseMobile }: SidebarProps) {
  const pathname = usePathname();
  const active = findActiveTab(groups, pathname)?.section ?? null;
  const [tip, setTip] = useState<TooltipState | null>(null);
  const { appearance, t } = useUiPrefs();

  // Tren man hinh nho luon hien day du (ngan keo); thu gon chi ap dung tu lg tro len
  const compact = collapsed && !mobileOpen;

  return (
    <>
      {mobileOpen && <div className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden" onClick={onCloseMobile} aria-hidden="true" />}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex flex-col border-r border-slate-200 bg-white transition-[width,transform] duration-200 ${
          mobileOpen ? 'w-64 translate-x-0' : '-translate-x-full lg:translate-x-0'
        } ${compact ? 'lg:w-16' : 'lg:w-64'}`}
        aria-label={t('shell.main_menu')}
        data-tour="sidebar"
      >
        <div className={`flex h-14 shrink-0 items-center gap-2 border-b border-slate-200 ${compact ? 'lg:justify-center lg:px-0' : ''} px-5`}>
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-600 text-sm font-bold text-white">HR</div>
          <span className={`font-semibold whitespace-nowrap text-slate-800 ${compact ? 'lg:hidden' : ''}`}>{appearance.app_name}</span>
          {mobileOpen && (
            <button type="button" onClick={onCloseMobile} className="ml-auto rounded-md p-1 text-slate-400 hover:bg-slate-100 lg:hidden" aria-label={t('shell.close_menu')}>
              <Icon name="close" />
            </button>
          )}
        </div>
        <nav className={`scrollbar-hover flex-1 overflow-x-hidden overflow-y-auto py-4 ${compact ? 'lg:px-2' : ''} px-3`} onScroll={() => setTip(null)}>
          {groups.map((g, gi) => (
            <div key={g.title} className={gi > 0 ? 'mt-5' : ''}>
              {compact ? (
                gi > 0 && <div className="mx-2 mb-3 hidden border-t border-slate-200 lg:block" />
              ) : null}
              <p className={`mb-1 px-2 text-[11px] font-semibold tracking-wider whitespace-nowrap text-slate-400 uppercase ${compact ? 'lg:hidden' : ''}`}>
                {g.title}
              </p>
              <ul className="space-y-0.5">
                {g.sections.map((section) => {
                  const isActive = active?.label === section.label;
                  return (
                    <li key={section.label}>
                      <Link
                        href={section.tabs[0].href}
                        onClick={onCloseMobile}
                        aria-label={compact ? section.label : undefined}
                        aria-current={isActive ? 'page' : undefined}
                        onMouseEnter={(e) => {
                          if (!compact) return;
                          const r = e.currentTarget.getBoundingClientRect();
                          setTip({ label: section.label, top: r.top + r.height / 2 });
                        }}
                        onMouseLeave={() => setTip(null)}
                        onFocus={(e) => {
                          if (!compact) return;
                          const r = e.currentTarget.getBoundingClientRect();
                          setTip({ label: section.label, top: r.top + r.height / 2 });
                        }}
                        onBlur={() => setTip(null)}
                        className={`flex items-center gap-3 rounded-md px-2 py-2 text-sm ${compact ? 'lg:justify-center' : ''} ${
                          isActive ? 'bg-brand-50 font-medium text-brand-700' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                        }`}
                      >
                        <Icon name={section.icon} className={`h-5 w-5 shrink-0 ${isActive ? 'text-brand-600' : 'text-slate-400'}`} />
                        <span className={`truncate ${compact ? 'lg:hidden' : ''}`}>{section.label}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
      </aside>
      {compact && tip && (
        <div
          role="tooltip"
          className="pointer-events-none fixed left-[72px] z-50 hidden -translate-y-1/2 rounded-md bg-slate-900 px-2.5 py-1.5 text-xs font-medium whitespace-nowrap text-white shadow-lg lg:block"
          style={{ top: tip.top }}
        >
          {tip.label}
          <span className="absolute top-1/2 -left-1 h-2 w-2 -translate-y-1/2 rotate-45 bg-slate-900" />
        </div>
      )}
    </>
  );
}
