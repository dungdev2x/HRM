import { ActionButton } from '@/components/ui/ActionButton';
import type { ChecklistItemStatus } from '@/types/onboarding';

/** Nut cap nhat 1 cong viec checklist: Xong / Bo qua / Mo lai */
export function ItemActions({ itemId, status }: { itemId: number; status: ChecklistItemStatus }) {
  const endpoint = `/api/checklist-items/${itemId}`;
  if (status !== 'pending') {
    return (
      <ActionButton endpoint={endpoint} method="PUT" body={{ status: 'pending' }} variant="ghost">
        Mở lại
      </ActionButton>
    );
  }
  return (
    <span className="inline-flex gap-1">
      <ActionButton endpoint={endpoint} method="PUT" body={{ status: 'done' }} variant="success" promptMessage="Ghi chú (không bắt buộc):" promptField="note">
        ✓ Xong
      </ActionButton>
      <ActionButton endpoint={endpoint} method="PUT" body={{ status: 'skipped' }} variant="ghost" promptMessage="Lý do bỏ qua:" promptField="note" promptRequired>
        Bỏ qua
      </ActionButton>
    </span>
  );
}
