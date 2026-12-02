import type { FormSection } from '@/components/ui/EntityForm';
import { ASSET_CONDITION_LABELS, ASSET_STATUS_LABELS, toOptions, type AssetStatus, type SelectOption } from '@/types';

export function assetCategorySections(): FormSection[] {
  return [
    {
      title: 'Loại tài sản',
      fields: [
        { name: 'code', label: 'Mã loại', type: 'text', required: true, placeholder: 'VD: LAPTOP' },
        { name: 'name', label: 'Tên loại', type: 'text', required: true },
        { name: 'depreciation_months', label: 'Số tháng khấu hao', type: 'number', min: 1, helpText: 'Dùng để tính giá trị còn lại theo phương pháp đường thẳng' },
        { name: 'description', label: 'Mô tả', type: 'textarea' },
      ],
    },
  ];
}

export function assetSections(opts: { categories: SelectOption[]; departments: SelectOption[]; isAssigned: boolean }): FormSection[] {
  const statusOptions = toOptions(ASSET_STATUS_LABELS).filter((o) => opts.isAssigned || (o.value as AssetStatus) !== 'assigned');
  return [
    {
      title: 'Thông tin chung',
      fields: [
        { name: 'asset_code', label: 'Mã tài sản', type: 'text', placeholder: 'Bỏ trống để tự sinh (TS0001)' },
        { name: 'name', label: 'Tên tài sản', type: 'text', required: true },
        { name: 'category_id', label: 'Loại tài sản', type: 'select', options: opts.categories },
        { name: 'department_id', label: 'Phòng ban quản lý', type: 'select', options: opts.departments },
        { name: 'brand', label: 'Hãng', type: 'text' },
        { name: 'model', label: 'Model', type: 'text' },
        { name: 'serial_no', label: 'Số serial', type: 'text' },
        {
          name: 'status',
          label: 'Trạng thái',
          type: 'select',
          required: true,
          options: statusOptions,
          disabled: opts.isAssigned,
          helpText: opts.isAssigned ? 'Tài sản đang được cấp phát. Thu hồi trước khi đổi trạng thái' : undefined,
        },
        { name: 'asset_condition', label: 'Tình trạng', type: 'select', required: true, options: toOptions(ASSET_CONDITION_LABELS) },
      ],
    },
    {
      title: 'Mua sắm & bảo hành',
      fields: [
        { name: 'purchase_date', label: 'Ngày mua', type: 'date' },
        { name: 'purchase_price', label: 'Giá mua (VND)', type: 'money' },
        { name: 'supplier', label: 'Nhà cung cấp', type: 'text' },
        { name: 'warranty_until', label: 'Bảo hành đến', type: 'date' },
        { name: 'note', label: 'Ghi chú', type: 'textarea' },
      ],
    },
  ];
}

export function assignSections(employees: SelectOption[]): FormSection[] {
  return [
    {
      fields: [
        { name: 'employee_id', label: 'Cấp cho nhân viên', type: 'select', required: true, options: employees, colSpan: 2 },
        { name: 'assigned_date', label: 'Ngày cấp phát', type: 'date', required: true },
        { name: 'expected_return_date', label: 'Dự kiến thu hồi', type: 'date' },
        { name: 'condition_on_assign', label: 'Tình trạng khi giao', type: 'select', required: true, options: toOptions(ASSET_CONDITION_LABELS) },
        { name: 'note', label: 'Ghi chú', type: 'text' },
      ],
    },
  ];
}

export function returnSections(): FormSection[] {
  return [
    {
      fields: [
        { name: 'returned_date', label: 'Ngày thu hồi', type: 'date', required: true },
        {
          name: 'condition_on_return',
          label: 'Tình trạng khi nhận lại',
          type: 'select',
          required: true,
          options: toOptions(ASSET_CONDITION_LABELS),
          helpText: 'Chọn “Kém” sẽ chuyển tài sản sang trạng thái Hỏng',
        },
        { name: 'note', label: 'Ghi chú', type: 'text', colSpan: 2 },
      ],
    },
  ];
}
