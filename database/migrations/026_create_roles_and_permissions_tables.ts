import { defaultPermissionsFor } from '../../src/lib/permissions';
import { TABLE_OPTIONS, TIMESTAMPS, type Migration } from '../types';

/** 5 vai tro he thong co san */
const SYSTEM_ROLES: { code: string; name: string; description: string }[] = [
  { code: 'admin', name: 'Quản trị hệ thống', description: 'Toàn quyền trên hệ thống' },
  { code: 'hr', name: 'Nhân sự', description: 'Quản lý hồ sơ, chấm công, nghỉ phép, tuyển dụng, đào tạo' },
  { code: 'accountant', name: 'Kế toán', description: 'Quản lý lương, tài chính, tài sản' },
  { code: 'manager', name: 'Quản lý', description: 'Trưởng phòng / quản lý trực tiếp: duyệt đơn của cấp dưới' },
  { code: 'employee', name: 'Nhân viên', description: 'Tự phục vụ: chấm công, xin nghỉ, xem phiếu lương' },
];

const esc = (s: string): string => s.replace(/'/g, "''");

/** Sinh cau INSERT quyen mac dinh cho tung vai tro he thong */
function permissionInserts(): string[] {
  return SYSTEM_ROLES.map((r) => {
    const values = defaultPermissionsFor(r.code).map((key) => {
      const [module, action] = key.split(':');
      return `((SELECT id FROM roles WHERE code = '${r.code}'), '${module}', '${action}')`;
    });
    return values.length
      ? `INSERT INTO role_permissions (role_id, module, action) VALUES ${values.join(',\n')}`
      : 'SELECT 1';
  });
}

const migration: Migration = {
  description: 'Tao bang vai tro (roles) va phan quyen (role_permissions); users.role tham chieu roles.code',
  up: [
    `CREATE TABLE roles (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      code VARCHAR(50) NOT NULL,
      name VARCHAR(100) NOT NULL,
      description VARCHAR(255) NULL,
      is_system TINYINT(1) NOT NULL DEFAULT 0 COMMENT 'Vai tro he thong: khong doi ma, khong xoa',
      ${TIMESTAMPS},
      UNIQUE KEY uq_roles_code (code)
    ) ${TABLE_OPTIONS}`,
    `CREATE TABLE role_permissions (
      role_id INT UNSIGNED NOT NULL,
      module VARCHAR(50) NOT NULL COMMENT 'Ma module, vd: employees',
      action ENUM('view','view_all','approve','manage') NOT NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (role_id, module, action),
      CONSTRAINT fk_role_permissions_role FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE
    ) ${TABLE_OPTIONS}`,
    `INSERT INTO roles (code, name, description, is_system) VALUES ${SYSTEM_ROLES.map(
      (r) => `('${r.code}', '${esc(r.name)}', '${esc(r.description)}', 1)`,
    ).join(', ')}`,
    ...permissionInserts(),
    // users.role: ENUM -> ma vai tro, rang buoc toi roles.code
    `ALTER TABLE users MODIFY COLUMN role VARCHAR(50) NOT NULL DEFAULT 'employee'`,
    `ALTER TABLE users ADD CONSTRAINT fk_users_role FOREIGN KEY (role) REFERENCES roles(code) ON UPDATE CASCADE`,
  ],
  down: [
    'ALTER TABLE users DROP FOREIGN KEY fk_users_role',
    `UPDATE users SET role = 'employee' WHERE role NOT IN ('admin','hr','accountant','manager','employee')`,
    `ALTER TABLE users MODIFY COLUMN role ENUM('admin','hr','accountant','manager','employee') NOT NULL DEFAULT 'employee'`,
    'DROP TABLE IF EXISTS role_permissions',
    'DROP TABLE IF EXISTS roles',
  ],
};

export default migration;
