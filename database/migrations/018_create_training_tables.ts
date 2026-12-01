import { TABLE_OPTIONS, TIMESTAMPS, type Migration } from '../types';

const migration: Migration = {
  description: 'Tao bang dao tao: khoa hoc va dang ky hoc',
  up: [
    `CREATE TABLE training_courses (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      code VARCHAR(30) NOT NULL,
      title VARCHAR(255) NOT NULL,
      description TEXT NULL,
      course_type ENUM('internal','external','online') NOT NULL DEFAULT 'internal',
      trainer VARCHAR(150) NULL,
      provider VARCHAR(150) NULL,
      location VARCHAR(255) NULL,
      start_date DATE NOT NULL,
      end_date DATE NOT NULL,
      duration_hours DECIMAL(6,1) NULL,
      cost_per_person DECIMAL(15,2) NOT NULL DEFAULT 0,
      capacity SMALLINT UNSIGNED NULL,
      is_mandatory TINYINT(1) NOT NULL DEFAULT 0,
      status ENUM('planned','ongoing','completed','cancelled') NOT NULL DEFAULT 'planned',
      ${TIMESTAMPS},
      UNIQUE KEY uq_training_courses_code (code)
    ) ${TABLE_OPTIONS}`,
    `CREATE TABLE training_enrollments (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      course_id INT UNSIGNED NOT NULL,
      employee_id INT UNSIGNED NOT NULL,
      status ENUM('registered','attending','completed','failed','cancelled') NOT NULL DEFAULT 'registered',
      score DECIMAL(5,2) NULL,
      certificate_url VARCHAR(500) NULL,
      feedback TEXT NULL,
      feedback_rating TINYINT UNSIGNED NULL COMMENT 'Danh gia khoa hoc 1-5',
      ${TIMESTAMPS},
      UNIQUE KEY uq_enrollments (course_id, employee_id),
      CONSTRAINT fk_enrollments_course FOREIGN KEY (course_id) REFERENCES training_courses(id) ON DELETE CASCADE,
      CONSTRAINT fk_enrollments_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
    ) ${TABLE_OPTIONS}`,
  ],
  down: ['DROP TABLE IF EXISTS training_enrollments', 'DROP TABLE IF EXISTS training_courses'],
};

export default migration;
