'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { findActiveTab, type NavGroup } from './navigation';

/**
 * Thanh tab cua section hien tai (vd Chấm công: Chấm công | Bảng công tháng | ...).
 * Chi hien tren chinh cac trang tab (trang danh sach), khong hien o trang chi tiet / them / sua
 * vi cac trang do da co breadcrumb.
 */
export function SectionTabs({ groups }: { groups: NavGroup[] }) {
  const pathname = usePathname();
  const found = findActiveTab(groups, pathname);
  if (!found || found.section.tabs.length < 2 || found.tab.href !== pathname) return null;
  const { section, tab: activeTab } = found;

  return (
    // Chi cuon ngang (overflow-y-hidden); duong ke day ve bang inset shadow thay vi margin am
    // de tab dang chon khong tran xuong lam xuat hien thanh cuon doc.
    <nav
      aria-label={section.label}
      data-tour="section-tabs"
      className="mb-5 flex items-end gap-6 overflow-x-auto overflow-y-hidden shadow-[inset_0_-1px_0_0_var(--color-slate-200)]"
    >
      <span className="shrink-0 pb-2.5 text-xs font-semibold tracking-wide text-slate-400 uppercase">{section.label}</span>
      <div className="flex gap-1">
        {section.tabs.map((t) => {
          const isActive = t.href === activeTab.href;
          return (
            <Link
              key={t.href}
              href={t.href}
              aria-current={isActive ? 'page' : undefined}
              className={`border-b-2 px-3 pb-2.5 text-sm font-medium whitespace-nowrap ${
                isActive ? 'border-brand-600 text-brand-700' : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700'
              }`}
            >
              {t.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
