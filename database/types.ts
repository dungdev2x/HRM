/**
 * Dinh nghia cau truc mot file migration.
 * Moi migration gom danh sach cau lenh SQL chay khi "up" va khi "down" (rollback).
 * Luu y: MySQL tu dong commit cac lenh DDL, vi vay cac cau lenh duoc chay tuan tu.
 */
export interface Migration {
  /** Mo ta ngan gon migration */
  description: string;
  /** Cac cau lenh SQL de ap dung migration */
  up: string[];
  /** Cac cau lenh SQL de hoan tac migration (chay theo thu tu khai bao) */
  down: string[];
}

/** Tuy chon chung cho moi bang: InnoDB + utf8mb4 de luu tieng Viet day du */
export const TABLE_OPTIONS = 'ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci';

/** Cot thoi gian tao/cap nhat dung chung */
export const TIMESTAMPS = `created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP`;

/** Ban ghi trong bang `migrations` theo doi cac migration da chay */
export interface MigrationRecord {
  id: number;
  name: string;
  batch: number;
  executed_at: string;
}
