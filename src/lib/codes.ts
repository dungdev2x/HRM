import 'server-only';
import { getPool, queryScalar, type Queryable } from './db';

/**
 * Sinh ma tu dong dang PREFIX-YYYYMM-0001 (vd: EXP-202611-0001).
 * Dem theo tien to trong cot chi dinh cua bang.
 */
export async function generateMonthlyCode(
  prefix: string,
  table: string,
  column: string,
  conn: Queryable = getPool(),
  date: Date = new Date(),
): Promise<string> {
  const ym = `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}`;
  const base = `${prefix}-${ym}-`;
  const last = await queryScalar<string>(
    `SELECT \`${column}\` FROM \`${table}\` WHERE \`${column}\` LIKE ? ORDER BY \`${column}\` DESC LIMIT 1`,
    [`${base}%`],
    conn,
  );
  const next = last ? Number(last.slice(base.length)) + 1 : 1;
  return `${base}${String(next).padStart(4, '0')}`;
}

/** Sinh ma tuan tu dang PREFIX0001 (vd: NV0001) */
export async function generateSequentialCode(
  prefix: string,
  table: string,
  column: string,
  digits = 4,
  conn: Queryable = getPool(),
): Promise<string> {
  const last = await queryScalar<string>(
    `SELECT \`${column}\` FROM \`${table}\` WHERE \`${column}\` REGEXP ? ORDER BY CAST(SUBSTRING(\`${column}\`, ?) AS UNSIGNED) DESC LIMIT 1`,
    [`^${prefix}[0-9]+$`, prefix.length + 1],
    conn,
  );
  const next = last ? Number(last.slice(prefix.length)) + 1 : 1;
  return `${prefix}${String(next).padStart(digits, '0')}`;
}
