import 'server-only';
import { query, queryOne, WhereBuilder } from '@/lib/db';
import { NotFoundError } from '@/lib/errors';
import type { DirectoryEntry, OrgChartNode } from '@/types/selfservice';
import { getOrgAsOf } from './employee-change.service';

/**
 * Danh ba & so do to chuc.
 * QUYEN RIENG TU: chi tra ve thong tin cong viec (email cong ty, dien thoai, phong ban, chuc vu, quan ly).
 * Khong lay dia chi, CCCD, ngay sinh, luong, tai khoan ngan hang...
 */

const ACTIVE = "e.deleted_at IS NULL AND e.status NOT IN ('resigned','terminated')";

const SELECT_ENTRY = `
  SELECT e.id, e.employee_code, e.full_name, e.gender, e.email, e.phone, e.avatar_url,
         e.department_id, d.name AS department_name, e.position_id, p.name AS position_name,
         e.manager_id, m.full_name AS manager_name, e.hire_date,
         (SELECT COUNT(*) FROM employees s WHERE s.manager_id = e.id AND s.deleted_at IS NULL
            AND s.status NOT IN ('resigned','terminated')) AS direct_report_count
  FROM employees e
  LEFT JOIN departments d ON d.id = e.department_id
  LEFT JOIN positions p ON p.id = e.position_id
  LEFT JOIN employees m ON m.id = e.manager_id`;

export interface DirectoryFilter {
  search?: string;
  department_id?: number;
  position_id?: number;
  /** Chu cai dau cua TEN (tu cuoi cung trong ho ten), vd 'A' */
  letter?: string;
}

/** Bo dau tieng Viet, lay chu cai dau cua ten (tu cuoi) - "Nguyễn Văn An" -> "A" */
export function firstLetterOfGivenName(fullName: string): string {
  const given = fullName.trim().split(/\s+/).pop() ?? '';
  const c = given
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .charAt(0)
    .toUpperCase();
  return /[A-Z]/.test(c) ? c : '#';
}

export async function listDirectory(filter: DirectoryFilter = {}): Promise<DirectoryEntry[]> {
  const w = new WhereBuilder();
  w.raw(ACTIVE);
  w.like(['e.full_name', 'e.employee_code', 'e.email', 'e.phone', 'p.name', 'd.name'], filter.search);
  w.add('e.department_id = ?', filter.department_id);
  w.add('e.position_id = ?', filter.position_id);
  const rows = await query<DirectoryEntry>(`${SELECT_ENTRY} ${w.sql()}`, w.params);
  const list = rows.map((r) => ({ ...r, direct_report_count: Number(r.direct_report_count) }));
  // Sap xep theo TEN (tu cuoi) kieu Viet Nam, roi ho ten day du
  list.sort((a, b) => {
    const ga = a.full_name.trim().split(/\s+/).pop() ?? '';
    const gb = b.full_name.trim().split(/\s+/).pop() ?? '';
    return ga.localeCompare(gb, 'vi') || a.full_name.localeCompare(b.full_name, 'vi');
  });
  return filter.letter ? list.filter((r) => firstLetterOfGivenName(r.full_name) === filter.letter) : list;
}

export interface DirectoryProfile extends DirectoryEntry {
  direct_reports: { id: number; full_name: string; position_name: string | null }[];
}

export async function getDirectoryProfile(id: number): Promise<DirectoryProfile> {
  const entry = await queryOne<DirectoryEntry>(`${SELECT_ENTRY} WHERE e.id = ? AND ${ACTIVE}`, [id]);
  if (!entry) throw new NotFoundError('Nhân viên');
  const reports = await query<{ id: number; full_name: string; position_name: string | null }>(
    `SELECT e.id, e.full_name, p.name AS position_name FROM employees e
     LEFT JOIN positions p ON p.id = e.position_id
     WHERE e.manager_id = ? AND ${ACTIVE} ORDER BY e.full_name`,
    [id],
  );
  return { ...entry, direct_report_count: Number(entry.direct_report_count), direct_reports: reports };
}

interface PersonRow {
  id: number;
  full_name: string;
  manager_id: number | null;
  position_name: string | null;
  department_name: string | null;
  level: number | null;
}

/**
 * So do theo quan ly truc tiep (employees.manager_id).
 * Goc = nhan vien khong co quan ly (hoac quan ly da nghi viec). Chong vong lap neu du lieu sai.
 */
export async function getPeopleOrgChart(asOf?: string): Promise<OrgChartNode[]> {
  // asOf: dung lai quan he quan ly / phong ban / chuc vu tai ngay do (ho so theo thoi gian)
  const rows: PersonRow[] = asOf
    ? (await getOrgAsOf(asOf)).map((p) => ({
        id: p.id,
        full_name: p.full_name,
        manager_id: p.manager_id,
        position_name: p.position_name,
        department_name: p.department_name,
        level: p.position_level,
      }))
    : await query<PersonRow>(
        `SELECT e.id, e.full_name, e.manager_id, p.name AS position_name, d.name AS department_name, p.level
         FROM employees e
         LEFT JOIN positions p ON p.id = e.position_id
         LEFT JOIN departments d ON d.id = e.department_id
         WHERE ${ACTIVE}`,
      );
  const ids = new Set(rows.map((r) => r.id));
  const byManager = new Map<number | null, PersonRow[]>();
  for (const r of rows) {
    const key = r.manager_id && ids.has(r.manager_id) && r.manager_id !== r.id ? r.manager_id : null;
    const list = byManager.get(key) ?? [];
    list.push(r);
    byManager.set(key, list);
  }
  const sortRows = (list: PersonRow[]): PersonRow[] =>
    [...list].sort((a, b) => (b.level ?? 0) - (a.level ?? 0) || a.full_name.localeCompare(b.full_name, 'vi'));

  const visited = new Set<number>();
  const build = (r: PersonRow): OrgChartNode => {
    visited.add(r.id);
    const children = sortRows(byManager.get(r.id) ?? [])
      .filter((c) => !visited.has(c.id))
      .map(build);
    return {
      id: `e${r.id}`,
      name: r.full_name,
      title: r.position_name,
      subtitle: r.department_name,
      employee_id: r.id,
      count: children.length,
      children,
    };
  };
  const roots = sortRows(byManager.get(null) ?? []).map(build);
  // Nhan vien nam trong vong lap quan ly (du lieu loi) van duoc hien o goc
  for (const r of rows) if (!visited.has(r.id)) roots.push(build(r));
  return roots;
}

interface DeptRow {
  id: number;
  name: string;
  code: string;
  parent_id: number | null;
  manager_id: number | null;
  manager_name: string | null;
  manager_position: string | null;
  headcount: number;
}

/**
 * So do theo cay phong ban: moi nut la phong ban, kem truong phong va so nhan su (gom phong ban con).
 * asOf: so nhan su tinh theo phong ban cua tung nhan vien tai ngay do (cay phong ban, truong phong lay hien tai).
 */
export async function getDepartmentOrgChart(asOf?: string): Promise<OrgChartNode[]> {
  const rows = await query<DeptRow>(
    `SELECT d.id, d.name, d.code, d.parent_id, d.manager_id, m.full_name AS manager_name, mp.name AS manager_position,
       (SELECT COUNT(*) FROM employees e WHERE e.department_id = d.id AND ${ACTIVE}) AS headcount
     FROM departments d
     LEFT JOIN employees m ON m.id = d.manager_id
     LEFT JOIN positions mp ON mp.id = m.position_id
     WHERE d.is_active = 1`,
  );
  if (asOf) {
    const headcount = new Map<number, number>();
    for (const p of await getOrgAsOf(asOf)) {
      if (p.department_id) headcount.set(p.department_id, (headcount.get(p.department_id) ?? 0) + 1);
    }
    for (const r of rows) r.headcount = headcount.get(r.id) ?? 0;
  }
  const ids = new Set(rows.map((r) => r.id));
  const visited = new Set<number>();
  const build = (r: DeptRow): OrgChartNode => {
    visited.add(r.id);
    const children = rows
      .filter((c) => c.parent_id === r.id && !visited.has(c.id))
      .sort((a, b) => a.name.localeCompare(b.name, 'vi'))
      .map(build);
    return {
      id: `d${r.id}`,
      name: r.name,
      title: r.manager_name ? `${r.manager_name}${r.manager_position ? ` · ${r.manager_position}` : ''}` : 'Chưa có trưởng phòng',
      subtitle: r.code,
      employee_id: r.manager_id,
      count: Number(r.headcount) + children.reduce((s, c) => s + c.count, 0),
      children,
    };
  };
  const roots = rows
    .filter((r) => !r.parent_id || !ids.has(r.parent_id))
    .sort((a, b) => a.name.localeCompare(b.name, 'vi'))
    .map(build);
  for (const r of rows) if (!visited.has(r.id)) roots.push(build(r));
  return roots;
}
