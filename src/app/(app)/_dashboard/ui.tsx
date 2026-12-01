import Link from 'next/link';
import type { ReactNode } from 'react';
import { Icon, type IconName } from '@/components/layout/icons';

/** Mot khoi tren bang dieu khien: tieu de + noi dung */
export function DashboardSection({
  title,
  description,
  actions,
  toolbar,
  children,
}: {
  title: string;
  description?: string;
  /** Nut / lien ket nho canh tieu de */
  actions?: ReactNode;
  /** Thanh cong cu rieng ben duoi tieu de (bo loc, xuat file...) */
  toolbar?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="mt-1 h-5 w-1 shrink-0 rounded-full bg-brand-500" aria-hidden="true" />
          <div>
            <h2 className="text-lg leading-tight font-semibold text-slate-900">{title}</h2>
            {description && <p className="mt-0.5 text-xs text-slate-500">{description}</p>}
          </div>
        </div>
        {actions}
      </div>
      {toolbar && <div className="card flex flex-wrap items-end justify-between gap-3 px-4 py-3">{toolbar}</div>}
      {children}
    </section>
  );
}

/** Mau bieu tuong / vach nhan theo sac thai */
const TONE: Record<'default' | 'warning' | 'danger' | 'good', { icon: string; bar: string }> = {
  default: { icon: 'bg-brand-50 text-brand-700', bar: '' },
  warning: { icon: 'bg-amber-50 text-amber-700', bar: 'bg-amber-400' },
  danger: { icon: 'bg-red-50 text-red-700', bar: 'bg-red-500' },
  good: { icon: 'bg-emerald-50 text-emerald-700', bar: 'bg-emerald-500' },
};

/** The thong ke nho gon (dung nhieu tren dashboard) */
export function Kpi({
  label,
  value,
  hint,
  href,
  icon,
  tone = 'default',
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  href?: string;
  /** Bieu tuong o goc phai (tuy chon) */
  icon?: IconName;
  tone?: 'default' | 'warning' | 'danger' | 'good';
}) {
  const t = TONE[tone];
  const body = (
    <div
      className={`card relative h-full overflow-hidden p-4 transition ${href ? 'group-hover:-translate-y-0.5 group-hover:border-slate-300 group-hover:shadow-md' : ''}`}
    >
      {t.bar && <span className={`absolute inset-x-0 top-0 h-0.5 ${t.bar}`} aria-hidden="true" />}
      <div className="flex items-start justify-between gap-3">
        <p className="text-[13px] leading-snug font-medium text-slate-500">{label}</p>
        {icon && (
          <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${t.icon}`} aria-hidden="true">
            <Icon name={icon} className="h-[18px] w-[18px]" />
          </span>
        )}
      </div>
      <p className={`text-2xl font-semibold tracking-tight text-slate-900 tabular-nums ${icon ? '-mt-1' : 'mt-1'} truncate`}>{value}</p>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
  return href ? (
    <Link href={href} className="group block h-full rounded-xl focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:outline-none">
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
