import { readFileSync } from 'node:fs';
import type { SslOptions } from 'mysql2';

/**
 * Cau hinh SSL cho ket noi MySQL (bat buoc voi dich vu cloud nhu TiDB Cloud, Aiven...).
 * - DB_SSL=true            -> bat TLS, kiem tra chung chi bang kho CA co san cua Node
 * - DB_SSL_CA=duong/dan.pem -> (tuy chon) dung file CA rieng
 * Khong dat DB_SSL -> ket noi thuong (MySQL tren may / mang noi bo).
 */
export function dbSslOptions(): SslOptions | undefined {
  if (!['1', 'true', 'yes'].includes(String(process.env.DB_SSL ?? '').toLowerCase())) return undefined;
  const ca = process.env.DB_SSL_CA ? readFileSync(process.env.DB_SSL_CA, 'utf8') : undefined;
  return { minVersion: 'TLSv1.2', rejectUnauthorized: true, ...(ca ? { ca } : {}) };
}
