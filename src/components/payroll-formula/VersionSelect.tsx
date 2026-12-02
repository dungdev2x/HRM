'use client';

import { useRouter } from 'next/navigation';
import { SelectField } from '@/components/ui/SelectField';
import type { SelectOption } from '@/types';

/** O chon phien ban cong thuc: doi phien ban -> tai lai trang voi ?version= */
export function VersionSelect({ options, value }: { options: SelectOption[]; value: string }) {
  const router = useRouter();
  return (
    <div>
      <label className="mb-1 block text-xs font-medium text-slate-500">Phiên bản công thức</label>
      <SelectField
        options={options}
        value={value}
        clearable={false}
        onChange={(v) => v && router.push(`/payroll/formulas?version=${v}`)}
      />
    </div>
  );
}
