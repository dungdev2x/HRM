import { TABLE_OPTIONS, TIMESTAMPS, type Migration } from '../types';

const migration: Migration = {
  description: 'Tao bang tai san: danh muc, tai san, cap phat / thu hoi',
  up: [
    `CREATE TABLE asset_categories (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      code VARCHAR(30) NOT NULL,
      name VARCHAR(150) NOT NULL,
      depreciation_months SMALLINT UNSIGNED NULL COMMENT 'So thang khau hao',
      description VARCHAR(255) NULL,
      ${TIMESTAMPS},
      UNIQUE KEY uq_asset_categories_code (code)
    ) ${TABLE_OPTIONS}`,
    `CREATE TABLE assets (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      asset_code VARCHAR(30) NOT NULL,
      name VARCHAR(255) NOT NULL,
      category_id INT UNSIGNED NULL,
      serial_no VARCHAR(100) NULL,
      brand VARCHAR(100) NULL,
      model VARCHAR(100) NULL,
      purchase_date DATE NULL,
      purchase_price DECIMAL(15,2) NULL,
      warranty_until DATE NULL,
      supplier VARCHAR(150) NULL,
      department_id INT UNSIGNED NULL COMMENT 'Phong ban quan ly',
      status ENUM('available','assigned','maintenance','broken','retired') NOT NULL DEFAULT 'available',
      asset_condition ENUM('new','good','fair','poor') NOT NULL DEFAULT 'new',
      current_holder_id INT UNSIGNED NULL,
      note TEXT NULL,
      ${TIMESTAMPS},
      UNIQUE KEY uq_assets_code (asset_code),
      KEY idx_assets_status (status),
      CONSTRAINT fk_assets_category FOREIGN KEY (category_id) REFERENCES asset_categories(id) ON DELETE SET NULL,
      CONSTRAINT fk_assets_department FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE SET NULL,
      CONSTRAINT fk_assets_holder FOREIGN KEY (current_holder_id) REFERENCES employees(id) ON DELETE SET NULL
    ) ${TABLE_OPTIONS}`,
    `CREATE TABLE asset_assignments (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      asset_id INT UNSIGNED NOT NULL,
      employee_id INT UNSIGNED NOT NULL,
      assigned_date DATE NOT NULL,
      expected_return_date DATE NULL,
      returned_date DATE NULL,
      condition_on_assign ENUM('new','good','fair','poor') NOT NULL DEFAULT 'good',
      condition_on_return ENUM('new','good','fair','poor') NULL,
      note VARCHAR(500) NULL,
      assigned_by INT UNSIGNED NULL,
      ${TIMESTAMPS},
      KEY idx_asset_assignments_asset (asset_id),
      KEY idx_asset_assignments_employee (employee_id),
      CONSTRAINT fk_asset_assignments_asset FOREIGN KEY (asset_id) REFERENCES assets(id) ON DELETE CASCADE,
      CONSTRAINT fk_asset_assignments_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
      CONSTRAINT fk_asset_assignments_by FOREIGN KEY (assigned_by) REFERENCES users(id) ON DELETE SET NULL
    ) ${TABLE_OPTIONS}`,
  ],
  down: [
    'DROP TABLE IF EXISTS asset_assignments',
    'DROP TABLE IF EXISTS assets',
    'DROP TABLE IF EXISTS asset_categories',
  ],
};

export default migration;
