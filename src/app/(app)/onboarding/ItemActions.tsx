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
      <ActionButton endpoint={endpoint} method="PUT" body={{ status: 'done' }} variant="success" promptTitle="Hoàn thành công việc" confirmMessage="Công việc sẽ được đánh dấu là đã hoàn thành. Bạn có thể ghi chú thêm kết quả thực hiện." promptMessage="Ghi chú (không bắt buộc)" promptField="note" confirmLabel="Xác nhận hoàn thành">
        ✓ Xong
      </ActionButton>
      <ActionButton endpoint={endpoint} method="PUT" body={{ status: 'skipped' }} variant="ghost" promptTitle="Bỏ qua công việc" confirmMessage="Công việc sẽ được đánh dấu là bỏ qua và không tính vào tiến độ còn lại của checklist." promptMessage="Lý do bỏ qua" promptField="note" promptRequired confirmLabel="Bỏ qua" tone="warning">
        Bỏ qua
      </ActionButton>
    </span>
  );
}
