import { TABLE_OPTIONS, TIMESTAMPS, type Migration } from '../types';

const migration: Migration = {
  description: 'Tao bang danh gia hieu suat: ky danh gia, muc tieu KPI, phieu danh gia',
  up: [
    `CREATE TABLE review_cycles (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(150) NOT NULL,
      cycle_type ENUM('monthly','quarterly','half_year','yearly','probation') NOT NULL DEFAULT 'quarterly',
      start_date DATE NOT NULL,
      end_date DATE NOT NULL,
      status ENUM('planned','in_progress','completed') NOT NULL DEFAULT 'planned',
      description VARCHAR(500) NULL,
      ${TIMESTAMPS}
    ) ${TABLE_OPTIONS}`,
    `CREATE TABLE performance_goals (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      review_cycle_id INT UNSIGNED NOT NULL,
      employee_id INT UNSIGNED NOT NULL,
      title VARCHAR(255) NOT NULL,
      description TEXT NULL,
      unit VARCHAR(30) NULL COMMENT 'Don vi do: %, VND, so luong...',
      target_value DECIMAL(15,2) NULL,
      actual_value DECIMAL(15,2) NULL,
      weight DECIMAL(5,2) NOT NULL DEFAULT 0 COMMENT 'Trong so (%)',
      progress TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'Tien do 0-100',
      status ENUM('not_started','in_progress','completed','cancelled') NOT NULL DEFAULT 'not_started',
      due_date DATE NULL,
      ${TIMESTAMPS},
      KEY idx_goals_cycle_employee (review_cycle_id, employee_id),
      CONSTRAINT fk_goals_cycle FOREIGN KEY (review_cycle_id) REFERENCES review_cycles(id) ON DELETE CASCADE,
      CONSTRAINT fk_goals_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
    ) ${TABLE_OPTIONS}`,
    `CREATE TABLE performance_reviews (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      review_cycle_id INT UNSIGNED NOT NULL,
      employee_id INT UNSIGNED NOT NULL,
      reviewer_id INT UNSIGNED NULL COMMENT 'Nguoi danh gia (quan ly)',
      self_score DECIMAL(5,2) NULL COMMENT 'Diem tu danh gia (0-100)',
      manager_score DECIMAL(5,2) NULL COMMENT 'Diem quan ly danh gia (0-100)',
      final_score DECIMAL(5,2) NULL,
      rating ENUM('A','B','C','D','E') NULL COMMENT 'A: Xuat sac ... E: Khong dat',
      strengths TEXT NULL,
      improvements TEXT NULL,
      employee_comment TEXT NULL,
      manager_comment TEXT NULL,
      status ENUM('draft','self_assessed','manager_reviewed','completed') NOT NULL DEFAULT 'draft',
      completed_at DATETIME NULL,
      ${TIMESTAMPS},
      UNIQUE KEY uq_reviews_cycle_employee (review_cycle_id, employee_id),
      CONSTRAINT fk_reviews_cycle FOREIGN KEY (review_cycle_id) REFERENCES review_cycles(id) ON DELETE CASCADE,
      CONSTRAINT fk_reviews_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
      CONSTRAINT fk_reviews_reviewer FOREIGN KEY (reviewer_id) REFERENCES employees(id) ON DELETE SET NULL
    ) ${TABLE_OPTIONS}`,
  ],
  down: [
    'DROP TABLE IF EXISTS performance_reviews',
    'DROP TABLE IF EXISTS performance_goals',
    'DROP TABLE IF EXISTS review_cycles',
  ],
};

export default migration;
