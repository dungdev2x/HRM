import { TABLE_OPTIONS, TIMESTAMPS, type Migration } from '../types';

const migration: Migration = {
  description: 'Tao bang rewards_disciplines (khen thuong / ky luat)',
  up: [
    `CREATE TABLE rewards_disciplines (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      employee_id INT UNSIGNED NOT NULL,
      record_type ENUM('reward','discipline') NOT NULL,
      title VARCHAR(255) NOT NULL,
      reason TEXT NULL,
      discipline_level ENUM('reprimand','warning','salary_reduction','demotion','dismissal') NULL,
      amount DECIMAL(15,2) NOT NULL DEFAULT 0 COMMENT 'Tien thuong (reward) hoac tien phat (discipline)',
      decision_no VARCHAR(50) NULL,
      decision_date DATE NOT NULL,
      include_in_payroll TINYINT(1) NOT NULL DEFAULT 1,
      payroll_period_id INT UNSIGNED NULL COMMENT 'Ky luong da tinh khoan nay',
      created_by INT UNSIGNED NULL,
      ${TIMESTAMPS},
      KEY idx_rewards_employee (employee_id, decision_date),
      CONSTRAINT fk_rewards_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
      CONSTRAINT fk_rewards_period FOREIGN KEY (payroll_period_id) REFERENCES payroll_periods(id) ON DELETE SET NULL,
      CONSTRAINT fk_rewards_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    ) ${TABLE_OPTIONS}`,
  ],
  down: ['DROP TABLE IF EXISTS rewards_disciplines'],
};

export default migration;
