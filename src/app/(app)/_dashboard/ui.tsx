import Link from 'next/link';
import type { ReactNode } from 'react';

/** Mot khoi tren bang dieu khien: tieu de + noi dung */
export function DashboardSection({
  title,
  description,
  actions,
  children,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-slate-200 pb-2">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
          {description && <p className="text-xs text-slate-500">{description}</p>}
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}

/** The thong ke nho gon (dung nhieu tren dashboard) */
export function Kpi({
  label,
  value,
  hint,
  href,
  tone = 'default',
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  href?: string;
  tone?: 'default' | 'warning' | 'danger' | 'good';
}) {
  const toneCls = {
    default: 'border-slate-200',
    warning: 'border-amber-300 bg-amber-50/40',
    danger: 'border-red-300 bg-red-50/40',
    good: 'border-emerald-300 bg-emerald-50/40',
  }[tone];
  const body = (
    <div className={`h-full rounded-lg border bg-white p-4 shadow-sm transition-shadow ${href ? 'hover:shadow-md' : ''} ${toneCls}`}>
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-semibold text-slate-900">{value}</p>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
  return href ? (
    <Link href={href} className="block h-full">
      {body}
    </Link>
  ) : (
    body
  );
}

export function KpiGrid({ children, cols = 4 }: { children: ReactNode; cols?: 3 | 4 | 5 | 6 }) {
  const cls = {
    3: 'sm:grid-cols-2 lg:grid-cols-3',
    4: 'sm:grid-cols-2 xl:grid-cols-4',
    5: 'sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5',
    6: 'sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6',
  }[cols];
  return <div className={`grid gap-4 ${cls}`}>{children}</div>;
}

/** Danh sach ngan (ten - gia tri) trong card */
export function MiniList({ items, empty }: { items: { key: string | number; label: ReactNode; value: ReactNode; href?: string }[]; empty: string }) {
  if (items.length === 0) return <p className="text-sm text-slate-400">{empty}</p>;
  return (
    <ul className="divide-y divide-slate-100 text-sm">
      {items.map((it) => (
        <li key={it.key} className="flex items-center justify-between gap-3 py-2">
          {it.href ? (
            <Link href={it.href} className="truncate text-slate-700 hover:text-brand-700">
              {it.label}
            </Link>
          ) : (
            <span className="truncate text-slate-700">{it.label}</span>
          )}
          <span className="shrink-0 text-slate-500">{it.value}</span>
        </li>
      ))}
    </ul>
  );
}
