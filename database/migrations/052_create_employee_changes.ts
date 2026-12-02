import { TABLE_OPTIONS, TIMESTAMPS, type Migration } from '../types';

/**
 * Ho so theo thoi gian (effective-dated): quyet dinh nhan su co ngay hieu luc.
 *
 * - employee_changes: moi quyet dinh luu tap thay doi { truong: { from, to } } tren cac truong
 *   duoc theo doi cua employees. Trang thai: scheduled (cho hieu luc) / applied / cancelled.
 * - employee_job_histories.employee_change_id: dong "qua trinh cong tac" sinh ra khi 1 quyet dinh
 *   duoc ap dung tro ve quyet dinh goc. Giu nguyen bang cu (bao cao BHXH, cac module khac dang ghi vao),
 *   tab lich su gop 2 nguon thanh 1 dong thoi gian va bo qua dong da lien ket de khong hien trung.
 *
 * TiDB: cot moi va KEY/FK tren cot do duoc them bang 2 cau ALTER rieng.
 */
const migration: Migration = {
  description: 'Quyet dinh nhan su co ngay hieu luc (employee_changes) + lien ket qua trinh cong tac',
  up: [
    `CREATE TABLE employee_changes (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      employee_id INT UNSIGNED NOT NULL,
      change_type ENUM('promotion','transfer','salary_adjustment','manager_change','employment_change','other') NOT NULL
        COMMENT 'Thang chuc-bo nhiem / dieu chuyen / dieu chinh luong / doi quan ly / doi loai hinh-trang thai / khac',
      decision_no VARCHAR(50) NULL COMMENT 'So quyet dinh',
      decision_date DATE NULL COMMENT 'Ngay ky quyet dinh',
      effective_date DATE NOT NULL COMMENT 'Ngay hieu luc',
      changes JSON NOT NULL COMMENT '{ "department_id": { "from": 1, "to": 2 }, ... }',
      status ENUM('scheduled','applied','cancelled') NOT NULL DEFAULT 'scheduled',
      note VARCHAR(500) NULL,
      attachment_url VARCHAR(500) NULL,
      created_by INT UNSIGNED NULL,
      applied_at DATETIME NULL,
      cancelled_by INT UNSIGNED NULL,
      cancelled_at DATETIME NULL,
      cancel_reason VARCHAR(255) NULL,
      ${TIMESTAMPS},
      KEY idx_employee_changes_employee (employee_id, effective_date),
      KEY idx_employee_changes_due (status, effective_date),
      CONSTRAINT fk_employee_changes_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
      CONSTRAINT fk_employee_changes_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
      CONSTRAINT fk_employee_changes_canceller FOREIGN KEY (cancelled_by) REFERENCES users(id) ON DELETE SET NULL
    ) ${TABLE_OPTIONS}`,
    `ALTER TABLE employee_job_histories
      ADD COLUMN employee_change_id INT UNSIGNED NULL COMMENT 'Quyet dinh goc (employee_changes) neu dong nay sinh ra khi ap dung quyet dinh' AFTER employee_id`,
    `ALTER TABLE employee_job_histories
      ADD KEY idx_job_histories_change (employee_change_id),
      ADD CONSTRAINT fk_job_histories_change FOREIGN KEY (employee_change_id) REFERENCES employee_changes(id) ON DELETE SET NULL`,
  ],
  down: [
    'ALTER TABLE employee_job_histories DROP FOREIGN KEY fk_job_histories_change',
    'ALTER TABLE employee_job_histories DROP KEY idx_job_histories_change',
    'ALTER TABLE employee_job_histories DROP COLUMN employee_change_id',
    'DROP TABLE IF EXISTS employee_changes',
  ],
};

export default migration;
