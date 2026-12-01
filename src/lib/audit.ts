import 'server-only';
import type { NextRequest } from 'next/server';
import type { SessionUser } from '@/types';
import { execute, type Queryable, getPool } from './db';

export interface AuditEntry {
  user: SessionUser | null;
  action: string;
  entity: string;
  entityId?: number | null;
  description?: string;
  changes?: Record<string, unknown> | null;
  req?: NextRequest;
}

/** Ghi nhat ky thao tac. Khong lam hong luong chinh neu ghi log loi. */
export async function writeAudit(entry: AuditEntry, conn: Queryable = getPool()): Promise<void> {
  try {
    await execute(
      `INSERT INTO audit_logs (user_id, action, entity, entity_id, description, changes, ip_address, user_agent)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        entry.user?.id ?? null,
        entry.action,
        entry.entity,
        entry.entityId ?? null,
        entry.description ?? null,
        entry.changes ? JSON.stringify(entry.changes) : null,
        entry.req?.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null,
        entry.req?.headers.get('user-agent')?.slice(0, 500) ?? null,
      ],
      conn,
    );
  } catch (err) {
    console.error('[AUDIT] Khong ghi duoc nhat ky', err);
  }
}
