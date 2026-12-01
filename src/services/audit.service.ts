import 'server-only';
import { paginate, query, WhereBuilder } from '@/lib/db';
import type { AuditLogWithUser, Paginated } from '@/types';

export interface AuditFilter {
  search?: string;
  entity?: string;
  action?: string;
  user_id?: string;
  from?: string;
  to?: string;
}

export async function listAuditLogs(filter: AuditFilter, page: number, pageSize: number): Promise<Paginated<AuditLogWithUser>> {
  const w = new WhereBuilder();
  w.like(['a.description', 'u.email', 'u.full_name'], filter.search);
  w.add('a.entity = ?', filter.entity);
  w.add('a.action = ?', filter.action);
  w.add('a.user_id = ?', filter.user_id ? Number(filter.user_id) : undefined);
  w.add('a.created_at >= ?', filter.from);
  w.add('a.created_at < DATE_ADD(?, INTERVAL 1 DAY)', filter.to);
  const from = 'FROM audit_logs a LEFT JOIN users u ON u.id = a.user_id';
  return paginate<AuditLogWithUser>(
    `SELECT a.*, u.full_name AS user_name, u.email AS user_email ${from} ${w.sql()} ORDER BY a.id DESC`,
    `SELECT COUNT(*) ${from} ${w.sql()}`,
    w.params,
    page,
    pageSize,
  );
}

/** Danh sach gia tri entity / action da xuat hien (cho bo loc) */
export async function auditDistinctValues(): Promise<{ entities: string[]; actions: string[] }> {
  const [entities, actions] = await Promise.all([
    query<{ v: string }>('SELECT DISTINCT entity AS v FROM audit_logs ORDER BY v'),
    query<{ v: string }>('SELECT DISTINCT action AS v FROM audit_logs ORDER BY v'),
  ]);
  return { entities: entities.map((r) => r.v), actions: actions.map((r) => r.v) };
}
