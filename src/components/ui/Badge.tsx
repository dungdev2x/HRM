import type { ReactNode } from 'react';

export type BadgeTone = 'gray' | 'blue' | 'green' | 'yellow' | 'red' | 'purple' | 'orange';

const TONE_CLASSES: Record<BadgeTone, string> = {
  gray: 'bg-slate-100 text-slate-700 ring-slate-200',
  blue: 'bg-blue-50 text-blue-700 ring-blue-200',
  green: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  yellow: 'bg-amber-50 text-amber-700 ring-amber-200',
  red: 'bg-red-50 text-red-700 ring-red-200',
  purple: 'bg-violet-50 text-violet-700 ring-violet-200',
  orange: 'bg-orange-50 text-orange-700 ring-orange-200',
};

export function Badge({ tone = 'gray', children }: { tone?: BadgeTone; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${TONE_CLASSES[tone]}`}>
      {children}
    </span>
  );
}

/**
 * Mau mac dinh theo ten trang thai pho bien.
 * Cac module co the truyen `tones` rieng de ghi de.
 */
const DEFAULT_STATUS_TONES: Record<string, BadgeTone> = {
  pending: 'yellow',
  approved: 'green',
  rejected: 'red',
  cancelled: 'gray',
  draft: 'gray',
  active: 'green',
  open: 'green',
  closed: 'gray',
  expired: 'orange',
  terminated: 'red',
  probation: 'blue',
  on_leave: 'purple',
  resigned: 'gray',
  present: 'green',
  late: 'yellow',
  early_leave: 'orange',
  absent: 'red',
  holiday: 'purple',
  business_trip: 'blue',
  calculated: 'blue',
  confirmed: 'blue',
  paid: 'green',
  deducted: 'purple',
  completed: 'green',
  in_progress: 'blue',
  ongoing: 'blue',
  planned: 'gray',
  available: 'green',
  assigned: 'blue',
  maintenance: 'yellow',
  broken: 'red',
  retired: 'gray',
  hired: 'green',
  offer: 'purple',
  interview: 'blue',
  screening: 'yellow',
  applied: 'gray',
  passed: 'green',
  failed: 'red',
  no_show: 'orange',
  reward: 'green',
  discipline: 'red',
  urgent: 'red',
  high: 'orange',
  normal: 'blue',
  low: 'gray',
  // --- tac vu / email / nhap du lieu ---
  success: 'green',
  sent: 'green',
  running: 'blue',
  skipped: 'orange',
  partial: 'orange',
  // --- cong viec / checklist ---
  todo: 'gray',
  review: 'yellow',
  done: 'green',
  not_started: 'gray',
  // --- danh gia / thu viec ---
  self_assessed: 'blue',
  manager_reviewed: 'purple',
  pending_manager: 'yellow',
  pending_hr: 'orange',
  // --- van ban / ky dien tu ---
  pending_signature: 'yellow',
  signed: 'green',
  // --- dao tao / gan ket / doi qua ---
  registered: 'blue',
  attending: 'purple',
  new: 'blue',
  in_review: 'yellow',
  resolved: 'green',
  nominating: 'blue',
  voting: 'purple',
  delivered: 'green',
};

export interface StatusBadgeProps<K extends string> {
  value: K | null | undefined;
  labels: Record<K, string>;
  tones?: Partial<Record<K, BadgeTone>>;
}

export function StatusBadge<K extends string>({ value, labels, tones }: StatusBadgeProps<K>) {
  if (!value) return <span className="text-slate-400">—</span>;
  const tone = tones?.[value] ?? DEFAULT_STATUS_TONES[value] ?? 'gray';
  return <Badge tone={tone}>{labels[value] ?? value}</Badge>;
}

export function BooleanBadge({ value, yes = 'Có', no = 'Không' }: { value: boolean; yes?: string; no?: string }) {
  return <Badge tone={value ? 'green' : 'gray'}>{value ? yes : no}</Badge>;
}
