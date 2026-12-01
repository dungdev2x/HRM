'use client';

import { buttonClass } from '@/components/ui/Button';

export function PrintButton() {
  return (
    <button type="button" onClick={() => window.print()} className={`${buttonClass('secondary', 'md')} print:hidden`}>
      In phiếu lương
    </button>
  );
}
