'use client';

import { buttonClass } from '@/components/ui/Button';

export function PrintButton({ label = 'In hợp đồng' }: { label?: string }) {
  return (
    <button type="button" onClick={() => window.print()} className={buttonClass('secondary')}>
      {label}
    </button>
  );
}
