import type { Migration } from '../types';

/**
 * Lich ca: cho phep "xoa ca" cua mot ngay ke ca khi nhan vien co phan ca co dinh.
 * Ban ghi ca dieu chinh (is_override = 1) co shift_id = NULL nghia la NGHI ngay do,
 * uu tien hon phan ca co dinh / ca mac dinh.
 */
const migration: Migration = {
  description: 'Cho phep ca dieu chinh "nghi ngay nay" (shift_assignments.shift_id NULL khi is_override = 1)',
  up: [
    `ALTER TABLE shift_assignments
      MODIFY shift_id INT UNSIGNED NULL COMMENT 'NULL chi dung cho ca dieu chinh (is_override = 1): nghi ngay do'`,
  ],
  down: [
    'DELETE FROM shift_assignments WHERE shift_id IS NULL',
    'ALTER TABLE shift_assignments MODIFY shift_id INT UNSIGNED NOT NULL',
  ],
};

export default migration;
