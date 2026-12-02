'use client';

import { useT } from '@/components/providers/UiPrefsProvider';
import { DatePicker } from './DatePicker';

/** O nhap cua thanh loc: placeholder mac dinh theo ngon ngu nguoi dung */
export function FilterSearchInput({
  name,
  type,
  defaultValue,
  placeholder,
}: {
  name: string;
  type: string;
  defaultValue: string;
  placeholder?: string;
}) {
  const t = useT();
  if (type === 'date' || type === 'month') {
    // Bo chon ngay rieng (input an mang name -> van gui qua form GET)
    return <DatePicker name={name} mode={type} value={defaultValue} placeholder={placeholder} />;
  }
  return (
    <input
      name={name}
      type={type}
      defaultValue={defaultValue}
      placeholder={placeholder ?? (type === 'text' ? t('filter.keyword') : undefined)}
      className="input"
    />
  );
}
