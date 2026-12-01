import type { Timestamps } from './common';

/** Ban ghi bang departments */
export interface Department extends Timestamps {
  id: number;
  code: string;
  name: string;
  parent_id: number | null;
  manager_id: number | null;
  phone: string | null;
  email: string | null;
  location: string | null;
  description: string | null;
  is_active: boolean;
}

/** Phong ban kem thong tin lien ket */
export interface DepartmentWithStats extends Department {
  parent_name: string | null;
  manager_name: string | null;
  employee_count: number;
}

/** Nut trong cay to chuc */
export interface DepartmentTreeNode extends DepartmentWithStats {
  /** Tong nhan su gom ca cac phong ban con */
  total_employee_count: number;
  children: DepartmentTreeNode[];
}

/** Ban ghi bang positions */
export interface Position extends Timestamps {
  id: number;
  code: string;
  name: string;
  department_id: number | null;
  level: number;
  min_salary: number | null;
  max_salary: number | null;
  description: string | null;
  is_active: boolean;
}

export interface PositionWithDepartment extends Position {
  department_name: string | null;
  employee_count: number;
}

export const POSITION_LEVEL_LABELS: Record<number, string> = {
  1: 'Nhân viên',
  2: 'Chuyên viên',
  3: 'Trưởng nhóm',
  4: 'Trưởng phòng',
  5: 'Giám đốc khối',
  6: 'Ban giám đốc',
};
