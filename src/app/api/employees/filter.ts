import type { NextRequest } from 'next/server';
import type { EmployeeFilter } from '@/services/employee.service';
import type { EmployeeStatus, EmploymentType } from '@/types';

/** Doc bo loc nhan vien tu query string (dung chung cho export) */
export function parseEmployeeFilter(req: NextRequest): EmployeeFilter {
  const sp = req.nextUrl.searchParams;
  const num = (k: string): number | undefined => (Number(sp.get(k)) > 0 ? Number(sp.get(k)) : undefined);
  return {
    search: sp.get('search') ?? undefined,
    department_id: num('department_id'),
    position_id: num('position_id'),
    status: (sp.get('status') || undefined) as EmployeeStatus | undefined,
    employment_type: (sp.get('employment_type') || undefined) as EmploymentType | undefined,
    include_inactive: sp.get('include_inactive') === '1',
  };
}
