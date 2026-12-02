import 'server-only';
import { dbSslOptions } from './db-ssl';
import mysql, {
  type Pool,
  type PoolConnection,
  type ResultSetHeader,
  type RowDataPacket,
  type TypeCastField,
  type TypeCastNext,
} from 'mysql2/promise';
import type { Paginated } from '@/types';

/** Gia tri duoc phep truyen vao tham so SQL */
export type SqlValue = string | number | boolean | null | Date | SqlValue[];
export type SqlParams = SqlValue[];

/** Doi tuong co the thuc thi truy van: pool hoac connection trong transaction */
export type Queryable = Pool | PoolConnection;

declare global {
  // eslint-disable-next-line no-var
  var __hrmPool: Pool | undefined;
}

/** Chuyen TINYINT(1) thanh boolean de khop voi cac interface */
function typeCast(field: TypeCastField, next: TypeCastNext): unknown {
  if (field.type === 'TINY' && field.length === 1) {
    const value = field.string();
    return value === null ? null : value === '1';
  }
  if (field.type === 'JSON') {
    // Phai chi dinh utf8: mac dinh mysql2 doc cot JSON nhu BINARY lam hong chu tieng Viet
    const value = field.string('utf8');
    return value === null ? null : JSON.parse(value);
  }
  return next();
}

export function getPool(): Pool {
  if (!globalThis.__hrmPool) {
    globalThis.__hrmPool = mysql.createPool({
      host: process.env.DB_HOST ?? '127.0.0.1',
      port: Number(process.env.DB_PORT ?? 3306),
      user: process.env.DB_USER ?? 'root',
      password: process.env.DB_PASSWORD ?? '',
      database: process.env.DB_NAME ?? 'hrm',
      timezone: process.env.DB_TIMEZONE ?? '+07:00',
      connectionLimit: Number(process.env.DB_POOL_SIZE ?? 10),
      // DB tren cloud (TiDB Serverless...) tu dong ngat ket noi ranh: giu ket noi song va
      // tu dong dong ket noi ranh truoc khi server ngat, tranh loi ECONNRESET khi dung lai
      enableKeepAlive: true,
      keepAliveInitialDelay: 10_000,
      idleTimeout: Number(process.env.DB_IDLE_TIMEOUT_MS ?? 30_000),
      maxIdle: Number(process.env.DB_POOL_SIZE ?? 10),
      ssl: dbSslOptions(),
      dateStrings: true,
      decimalNumbers: true,
      supportBigNumbers: true,
      bigNumberStrings: false,
      typeCast,
    });
    // CSDL tren cloud (TiDB) mac dinh mui gio UTC: dat mui gio phien trung voi gio ung dung (VN)
    // de CURRENT_TIMESTAMP / NOW() khop voi gia tri ung dung ghi vao
    const tz = process.env.DB_TIMEZONE ?? '+07:00';
    globalThis.__hrmPool.pool.on('connection', (conn) => {
      conn.query('SET time_zone = ?', [tz]);
    });
  }
  return globalThis.__hrmPool;
}

/** Chay SELECT, tra ve danh sach ban ghi */
export async function query<T>(sql: string, params: SqlParams = [], conn: Queryable = getPool()): Promise<T[]> {
  const [rows] = await conn.query<RowDataPacket[]>(sql, params);
  return rows as unknown as T[];
}

/** Chay SELECT, tra ve ban ghi dau tien hoac null */
export async function queryOne<T>(sql: string, params: SqlParams = [], conn: Queryable = getPool()): Promise<T | null> {
  const rows = await query<T>(sql, params, conn);
  return rows[0] ?? null;
}

/** Lay 1 gia tri vo huong (vd COUNT(*)) */
export async function queryScalar<T extends string | number | null>(
  sql: string,
  params: SqlParams = [],
  conn: Queryable = getPool(),
): Promise<T | null> {
  const [rows] = await conn.query<RowDataPacket[]>(sql, params);
  const first = rows[0];
  if (!first) return null;
  const value = Object.values(first)[0];
  return (value ?? null) as T | null;
}

/** Chay INSERT/UPDATE/DELETE */
export async function execute(sql: string, params: SqlParams = [], conn: Queryable = getPool()): Promise<ResultSetHeader> {
  const [result] = await conn.query<ResultSetHeader>(sql, params);
  return result;
}

/** Chay nhieu thao tac trong 1 transaction */
export async function transaction<T>(fn: (conn: PoolConnection) => Promise<T>): Promise<T> {
  const conn = await getPool().getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

/** Loai bo cac key co gia tri undefined */
function definedEntries(data: Record<string, unknown>): [string, SqlValue][] {
  return Object.entries(data).filter(([, v]) => v !== undefined) as [string, SqlValue][];
}

/** Chen 1 ban ghi, tra ve id moi */
export async function insertRow(
  table: string,
  data: Record<string, unknown>,
  conn: Queryable = getPool(),
): Promise<number> {
  const entries = definedEntries(data);
  const columns = entries.map(([k]) => `\`${k}\``).join(', ');
  const placeholders = entries.map(() => '?').join(', ');
  const result = await execute(
    `INSERT INTO \`${table}\` (${columns}) VALUES (${placeholders})`,
    entries.map(([, v]) => v),
    conn,
  );
  return result.insertId;
}

/** Cap nhat ban ghi theo id (bo qua cac field undefined), tra ve so dong bi anh huong */
export async function updateRow(
  table: string,
  id: number,
  data: Record<string, unknown>,
  conn: Queryable = getPool(),
): Promise<number> {
  const entries = definedEntries(data);
  if (entries.length === 0) return 0;
  const sets = entries.map(([k]) => `\`${k}\` = ?`).join(', ');
  const result = await execute(
    `UPDATE \`${table}\` SET ${sets} WHERE id = ?`,
    [...entries.map(([, v]) => v), id],
    conn,
  );
  return result.affectedRows;
}

/** Xoa ban ghi theo id */
export async function deleteRow(table: string, id: number, conn: Queryable = getPool()): Promise<number> {
  const result = await execute(`DELETE FROM \`${table}\` WHERE id = ?`, [id], conn);
  return result.affectedRows;
}

/**
 * Truy van co phan trang.
 * @param selectSql cau SELECT day du (khong co LIMIT), vd "SELECT e.* FROM employees e WHERE ..."
 * @param countSql cau dem tuong ung, vd "SELECT COUNT(*) FROM employees e WHERE ..."
 */
export async function paginate<T>(
  selectSql: string,
  countSql: string,
  params: SqlParams,
  page: number,
  pageSize: number,
): Promise<Paginated<T>> {
  const safePage = Math.max(1, page);
  const safeSize = Math.min(Math.max(1, pageSize), 200);
  const [items, total] = await Promise.all([
    query<T>(`${selectSql} LIMIT ? OFFSET ?`, [...params, safeSize, (safePage - 1) * safeSize]),
    queryScalar<number>(countSql, params),
  ]);
  const totalCount = Number(total ?? 0);
  return {
    items,
    total: totalCount,
    page: safePage,
    pageSize: safeSize,
    totalPages: Math.max(1, Math.ceil(totalCount / safeSize)),
  };
}

/**
 * Bo dung menh de WHERE dong.
 * Vi du:
 *   const w = new WhereBuilder();
 *   w.add('e.status = ?', status);         // bo qua neu status undefined/''/null
 *   w.like(['e.full_name', 'e.email'], search);
 *   const sql = `SELECT ... ${w.sql()}`;  // -> "WHERE ..." hoac ""
 */
export class WhereBuilder {
  private readonly clauses: string[] = [];
  readonly params: SqlParams = [];

  /** Them dieu kien neu value co gia tri */
  add(clause: string, value?: SqlValue | undefined): this {
    if (value === undefined || value === null || value === '') return this;
    this.clauses.push(clause);
    this.params.push(value);
    return this;
  }

  /** Them dieu kien khong tham so (luon ap dung) */
  raw(clause: string, ...values: SqlValue[]): this {
    this.clauses.push(clause);
    this.params.push(...values);
    return this;
  }

  /** Tim kiem LIKE tren nhieu cot */
  like(columns: string[], search?: string | null): this {
    if (!search) return this;
    const term = `%${search.trim()}%`;
    this.clauses.push(`(${columns.map((c) => `${c} LIKE ?`).join(' OR ')})`);
    columns.forEach(() => this.params.push(term));
    return this;
  }

  sql(): string {
    return this.clauses.length ? `WHERE ${this.clauses.join(' AND ')}` : '';
  }
}
