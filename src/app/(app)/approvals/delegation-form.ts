import type { FormSection } from '@/components/ui/EntityForm';
import type { SelectOption } from '@/types';
import { APPROVAL_REQUEST_TYPE_LABELS, APPROVAL_REQUEST_TYPES } from '@/types/approval';

export const REQUEST_TYPE_OPTIONS: SelectOption[] = APPROVAL_REQUEST_TYPES.map((t) => ({ value: t, label: APPROVAL_REQUEST_TYPE_LABELS[t] }));

/** Form tao uy quyen duyet; quan tri duoc chon nguoi uy quyen (from_user_id) */
export function delegationFormSections(users: SelectOption[], canChooseFrom: boolean): FormSection[] {
  return [
    {
      fields: [
        ...(canChooseFrom
          ? [
              {
                name: 'from_user_id',
                label: 'Người vắng mặt (ủy quyền)',
                type: 'select' as const,
                options: users,
                helpText: 'Để trống = chính bạn',
              },
            ]
          : []),
        { name: 'to_user_id', label: 'Người duyệt thay', type: 'select', required: true, options: users },
        { name: 'start_date', label: 'Từ ngày', type: 'date', required: true },
        { name: 'end_date', label: 'Đến ngày', type: 'date', required: true },
        {
          name: 'request_types',
          label: 'Loại đơn',
          type: 'select',
          options: REQUEST_TYPE_OPTIONS,
          placeholder: 'Tất cả loại đơn',
          helpText: 'Để trống = ủy quyền mọi loại đơn',
        },
        { name: 'reason', label: 'Lý do', type: 'text', placeholder: 'VD: Nghỉ phép, đi công tác', colSpan: 2 },
      ],
    },
  ];
}
