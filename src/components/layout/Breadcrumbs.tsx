'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { findActiveTab } from './navigation';
import { useNavigation } from './NavigationContext';

export interface Breadcrumb {
  label: string;
  href?: string;
}

/**
 * Breadcrumb tu them cap "nhom" (section tren sidebar) vao dau neu trang khai bao chua co.
 * Vd trang khai bao [Hợp đồng › HD-001] -> hien thi [Nhân viên › Hợp đồng › HD-001].
 */
export function Breadcrumbs({ items }: { items: Breadcrumb[] }) {
  const pathname = usePathname();
  const groups = useNavigation();
  const section = findActiveTab(groups, pathname)?.section;

  const trail: Breadcrumb[] = [...items];
  if (section && section.tabs.length > 1 && trail[0]?.label !== section.label) {
    trail.unshift({ label: section.label, href: section.tabs[0].href });
  }
  if (trail.length === 0) return null;

  return (
    <nav aria-label="Breadcrumb" className="mb-1.5">
      <ol className="flex flex-wrap items-center gap-1 text-xs text-slate-500">
        {trail.map((b, i) => {
          const last = i === trail.length - 1;
          return (
            <li key={`${b.label}-${i}`} className="flex items-center gap-1">
              {i > 0 && (
                <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" className="h-3.5 w-3.5 text-slate-300">
                  <path
                    fillRule="evenodd"
                    d="M7.21 14.77a.75.75 0 0 1 .02-1.06L11.17 10 7.23 6.29a.75.75 0 1 1 1.04-1.08l4.5 4.25a.75.75 0 0 1 0 1.08l-4.5 4.25a.75.75 0 0 1-1.06-.02Z"
                    clipRule="evenodd"
                  />
                </svg>
              )}
              {b.href && !last ? (
                <Link href={b.href} className="hover:text-brand-600 hover:underline">
                  {b.label}
                </Link>
              ) : (
                <span aria-current={last ? 'page' : undefined} className={last ? 'font-medium text-slate-700' : ''}>
                  {b.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
