import Link from 'next/link';
import type { ReactNode } from 'react';

/** The thong ke tren dashboard */
export function StatCard({
  label,
  value,
  hint,
  href,
  tone = 'brand',
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  href?: string;
  tone?: 'brand' | 'green' | 'yellow' | 'red' | 'purple';
}) {
  const toneCls: Record<string, string> = {
    brand: 'border-l-brand-500',
    green: 'border-l-emerald-500',
    yellow: 'border-l-amber-500',
    red: 'border-l-red-500',
    purple: 'border-l-violet-500',
  };
  const content = (
    <div className={`card h-full border-l-4 ${toneCls[tone]} p-4 transition-shadow hover:shadow-md`}>
      <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">{label}</p>
      <p className="mt-1 text-2xl font-semibold text-slate-900">{value}</p>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
  // Link phai la block + h-full de card co link cao bang cac card khac trong cung hang luoi
  return href ? (
    <Link href={href} className="block h-full">
      {content}
    </Link>
  ) : (
    content
  );
}

export interface DescriptionItem {
  label: string;
  value: ReactNode;
  /** Chiem toan bo hang */
  full?: boolean;
}

/** Danh sach nhan - gia tri cho trang chi tiet */
export function DescriptionList({ items, columns = 2 }: { items: DescriptionItem[]; columns?: 2 | 3 }) {
  return (
    <dl className={`grid grid-cols-1 gap-x-6 gap-y-4 ${columns === 3 ? 'md:grid-cols-3' : 'md:grid-cols-2'}`}>
      {items.map((it) => (
        <div key={it.label} className={it.full ? 'md:col-span-full' : ''}>
          <dt className="text-xs font-medium text-slate-500">{it.label}</dt>
          <dd className="mt-0.5 text-sm whitespace-pre-line text-slate-800">
            {it.value === null || it.value === undefined || it.value === '' ? <span className="text-slate-400">—</span> : it.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export interface TabItem {
  href: string;
  label: string;
  active?: boolean;
}

/** Thanh tab dang link */
export function TabNav({ tabs }: { tabs: TabItem[] }) {
  return (
    <nav className="mb-4 flex gap-1 overflow-x-auto overflow-y-hidden border-b border-slate-200">
      {tabs.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          className={`border-b-2 px-4 py-2 text-sm font-medium whitespace-nowrap ${
            t.active ? 'border-brand-600 text-brand-700' : 'border-transparent text-slate-500 hover:text-slate-700'
          }`}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}

export interface SegmentItem {
  href: string;
  label: string;
  active?: boolean;
}

/** Cong tac chuyen che do xem trong cung 1 trang (vd Bang / Cay), khac voi tab dieu huong */
export function SegmentedNav({ items, label }: { items: SegmentItem[]; label?: string }) {
  return (
    <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5" role="group" aria-label={label}>
      {items.map((it) => (
        <Link
          key={it.href}
          href={it.href}
          aria-current={it.active ? 'page' : undefined}
          className={`rounded-md px-3 py-1 text-sm font-medium ${
            it.active ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'
          }`}
        >
          {it.label}
        </Link>
      ))}
    </div>
  );
}

export function EmptyState({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center py-12 text-center">
      <p className="text-base font-medium text-slate-700">{title}</p>
      {description && <p className="mt-1 text-sm text-slate-500">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/** Thanh tien do 0-100 */
export function ProgressBar({ value, tone = 'brand' }: { value: number; tone?: 'brand' | 'green' | 'red' | 'yellow' }) {
  const pct = Math.max(0, Math.min(100, value));
  const color = { brand: 'bg-brand-500', green: 'bg-emerald-500', red: 'bg-red-500', yellow: 'bg-amber-500' }[tone];
  return (
    <div className="flex items-center gap-2">
      <div className="h-2 w-full min-w-16 overflow-hidden rounded-full bg-slate-100">
        <div className={`h-full ${color}`} style={{ width: `${pct}%` }} />
      </div>
      <span className="w-10 text-right text-xs text-slate-500">{Math.round(pct)}%</span>
    </div>
  );
}
