import { APPROVAL_REQUEST_TYPE_LABELS, type ApprovalRequestType } from '@/types/approval';

/** Moi loai don mot mau rieng de nhan dien nhanh trong hop duyet */
const TYPE_CLASSES: Record<ApprovalRequestType, string> = {
  leave: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
  overtime: 'bg-amber-50 text-amber-700 ring-amber-200',
  attendance_adjustment: 'bg-sky-50 text-sky-700 ring-sky-200',
  expense_claim: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  salary_advance: 'bg-teal-50 text-teal-700 ring-teal-200',
  resignation: 'bg-rose-50 text-rose-700 ring-rose-200',
  business_trip: 'bg-violet-50 text-violet-700 ring-violet-200',
  profile_change: 'bg-slate-100 text-slate-700 ring-slate-200',
  probation_review: 'bg-orange-50 text-orange-700 ring-orange-200',
};

export function RequestTypeBadge({ type }: { type: ApprovalRequestType }) {
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${TYPE_CLASSES[type] ?? TYPE_CLASSES.profile_change}`}>
      {APPROVAL_REQUEST_TYPE_LABELS[type] ?? type}
    </span>
  );
}
