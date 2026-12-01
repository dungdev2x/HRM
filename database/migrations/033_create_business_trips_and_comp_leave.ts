import { TABLE_OPTIONS, TIMESTAMPS, type Migration } from '../types';

const migration: Migration = {
  description: 'Don cong tac (business_trips) va nghi bu quy doi tu lam them gio',
  up: [
    `ALTER TABLE overtime_requests
      ADD COLUMN compensate_with_leave TINYINT(1) NOT NULL DEFAULT 0
        COMMENT 'Quy doi thanh ngay nghi bu thay vi tra luong lam them' AFTER rate_multiplier,
      ADD COLUMN comp_leave_days DECIMAL(4,1) NULL COMMENT 'So ngay nghi bu da cong vao quy phep' AFTER compensate_with_leave`,
    `INSERT INTO leave_types (code, name, days_per_year, is_paid, requires_attachment, allow_carry_over, max_carry_over_days, color, description, is_active)
     SELECT 'COMP', 'Nghỉ bù', 0, 1, 0, 0, 0, '#00b894', 'Ngày nghỉ bù quy đổi từ giờ làm thêm vào ngày nghỉ / ngày lễ', 1
     FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM leave_types WHERE code = 'COMP')`,
    `CREATE TABLE business_trips (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      employee_id INT UNSIGNED NOT NULL,
      destination VARCHAR(255) NOT NULL,
      purpose VARCHAR(500) NOT NULL,
      start_date DATE NOT NULL,
      end_date DATE NOT NULL,
      start_session ENUM('full','morning','afternoon') NOT NULL DEFAULT 'full',
      end_session ENUM('full','morning','afternoon') NOT NULL DEFAULT 'full',
      total_days DECIMAL(5,1) NOT NULL COMMENT 'So ngay lam viec cong tac',
      transport ENUM('plane','train','bus','car','company_car','motorbike','other') NOT NULL DEFAULT 'car',
      estimated_cost DECIMAL(15,2) NOT NULL DEFAULT 0,
      advance_amount DECIMAL(15,2) NOT NULL DEFAULT 0 COMMENT 'So tien de nghi tam ung cho chuyen di',
      accommodation VARCHAR(255) NULL,
      note VARCHAR(500) NULL,
      status ENUM('pending','approved','rejected','cancelled','completed') NOT NULL DEFAULT 'pending',
      approver_id INT UNSIGNED NULL,
      approved_at DATETIME NULL,
      reject_reason VARCHAR(255) NULL,
      ${TIMESTAMPS},
      KEY idx_business_trips_employee (employee_id, start_date),
      KEY idx_business_trips_status (status),
      CONSTRAINT fk_business_trips_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
      CONSTRAINT fk_business_trips_approver FOREIGN KEY (approver_id) REFERENCES users(id) ON DELETE SET NULL
    ) ${TABLE_OPTIONS}`,
    `INSERT IGNORE INTO system_settings (setting_key, setting_value, value_type, group_name, label, description) VALUES
      ('leave.comp_hours_per_day', '8', 'number', 'attendance', 'Số giờ làm thêm quy đổi 1 ngày nghỉ bù',
       'Giờ làm thêm ngày nghỉ / lễ được quy đổi thành ngày nghỉ bù theo tỷ lệ này (làm tròn 0,5 ngày)')`,
  ],
  down: [
    "DELETE FROM system_settings WHERE setting_key = 'leave.comp_hours_per_day'",
    'DROP TABLE IF EXISTS business_trips',
    `DELETE FROM leave_types WHERE code = 'COMP' AND NOT EXISTS (SELECT 1 FROM leave_requests lr WHERE lr.leave_type_id = leave_types.id)`,
    'ALTER TABLE overtime_requests DROP COLUMN comp_leave_days, DROP COLUMN compensate_with_leave',
  ],
};

export default migration;
