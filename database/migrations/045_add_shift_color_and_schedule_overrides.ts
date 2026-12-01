import type { Migration } from '../types';

/** Bang mau mac dinh gan theo id ca (khop bang mau bieu do) */
const PALETTE = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];

const migration: Migration = {
  description: 'Them mau cho ca lam viec va co danh dau ca dieu chinh theo ngay (lich ca keo-tha)',
  up: [
    `ALTER TABLE work_shifts ADD COLUMN color VARCHAR(20) NULL COMMENT 'Mau hien thi tren lich ca (#rrggbb)' AFTER name`,
    `UPDATE work_shifts SET color = ELT(MOD(id - 1, ${PALETTE.length}) + 1, ${PALETTE.map((c) => `'${c}'`).join(', ')}) WHERE color IS NULL`,
    // TiDB: them cot va chi muc tren cot do phai la 2 lenh ALTER rieng
    `ALTER TABLE shift_assignments
      ADD COLUMN is_override TINYINT(1) NOT NULL DEFAULT 0
        COMMENT '1 = ca dieu chinh cho dung 1 ngay (tu lich keo-tha), uu tien hon phan ca co dinh' AFTER weekdays`,
    `ALTER TABLE shift_assignments ADD KEY idx_shift_assignments_override (employee_id, is_override, effective_from)`,
  ],
  down: [
    "DELETE FROM shift_assignments WHERE is_override = 1",
    'ALTER TABLE shift_assignments DROP KEY idx_shift_assignments_override, DROP COLUMN is_override',
    'ALTER TABLE work_shifts DROP COLUMN color',
  ],
};

export default migration;
