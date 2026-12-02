import 'dotenv/config';
import mysql, { type Connection } from 'mysql2/promise';
import { dbSslOptions } from '../src/lib/db-ssl';

export interface DbConfig {
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
  timezone: string;
}

export function readDbConfig(): DbConfig {
  return {
    host: process.env.DB_HOST ?? '127.0.0.1',
    port: Number(process.env.DB_PORT ?? 3306),
    user: process.env.DB_USER ?? 'root',
    password: process.env.DB_PASSWORD ?? '',
    database: process.env.DB_NAME ?? 'hrm',
    timezone: process.env.DB_TIMEZONE ?? '+07:00',
  };
}

/** Tao ket noi toi MySQL; tu tao database neu chua ton tai. */
export async function createConnection(): Promise<Connection> {
  const config = readDbConfig();
  const bootstrap = await mysql.createConnection({
    host: config.host,
    port: config.port,
    user: config.user,
    password: config.password,
    ssl: dbSslOptions(),
  });
  await bootstrap.query(
    `CREATE DATABASE IF NOT EXISTS \`${config.database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
  );
  await bootstrap.end();

  const conn = await mysql.createConnection({
    host: config.host,
    port: config.port,
    user: config.user,
    password: config.password,
    database: config.database,
    timezone: config.timezone,
    ssl: dbSslOptions(),
    dateStrings: true,
    decimalNumbers: true,
  });
  // Dong bo mui gio phien voi ung dung (TiDB cloud mac dinh UTC)
  await conn.query('SET time_zone = ?', [config.timezone]);
  return conn;
}
