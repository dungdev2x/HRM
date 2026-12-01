'use client';

import { useT } from '@/components/providers/UiPrefsProvider';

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
