import { TABLE_OPTIONS, TIMESTAMPS, type Migration } from '../types';

const migration: Migration = {
  description: 'Tao bang gan ket nhan vien: khao sat/eNPS, ghi nhan (kudos), hop thu gop y an danh',
  up: [
    `CREATE TABLE surveys (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      title VARCHAR(255) NOT NULL,
      description TEXT NULL,
      survey_type ENUM('enps','pulse','custom') NOT NULL DEFAULT 'custom',
      is_anonymous TINYINT(1) NOT NULL DEFAULT 1,
      start_date DATE NULL,
      end_date DATE NULL,
      status ENUM('draft','open','closed') NOT NULL DEFAULT 'draft',
      target_department_id INT UNSIGNED NULL COMMENT 'NULL = toan cong ty',
      created_by INT UNSIGNED NULL,
      ${TIMESTAMPS},
      KEY idx_surveys_status (status),
      CONSTRAINT fk_surveys_department FOREIGN KEY (target_department_id) REFERENCES departments(id) ON DELETE SET NULL,
      CONSTRAINT fk_surveys_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    ) ${TABLE_OPTIONS}`,
    `CREATE TABLE survey_questions (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      survey_id INT UNSIGNED NOT NULL,
      question_type ENUM('enps','rating_5','single_choice','multi_choice','text') NOT NULL,
      text VARCHAR(500) NOT NULL,
      options JSON NULL COMMENT 'Danh sach lua chon (single/multi choice)',
      required TINYINT(1) NOT NULL DEFAULT 1,
      sort_order SMALLINT UNSIGNED NOT NULL DEFAULT 0,
      KEY idx_survey_questions_survey (survey_id, sort_order),
      CONSTRAINT fk_survey_questions_survey FOREIGN KEY (survey_id) REFERENCES surveys(id) ON DELETE CASCADE
    ) ${TABLE_OPTIONS}`,
    `CREATE TABLE survey_participation (
      survey_id INT UNSIGNED NOT NULL,
      user_id INT UNSIGNED NOT NULL,
      responded_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (survey_id, user_id),
      CONSTRAINT fk_survey_participation_survey FOREIGN KEY (survey_id) REFERENCES surveys(id) ON DELETE CASCADE,
      CONSTRAINT fk_survey_participation_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ${TABLE_OPTIONS} COMMENT='Ghi nhan ai da tra loi (tach rieng khoi cau tra loi de bao toan an danh)'`,
    `CREATE TABLE survey_responses (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      survey_id INT UNSIGNED NOT NULL,
      respondent_user_id INT UNSIGNED NULL COMMENT 'NULL khi khao sat an danh',
      department_id INT UNSIGNED NULL COMMENT 'Phong ban nguoi tra loi (chi de thong ke nhom >= nguong an danh)',
      submitted_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      KEY idx_survey_responses_survey (survey_id),
      CONSTRAINT fk_survey_responses_survey FOREIGN KEY (survey_id) REFERENCES surveys(id) ON DELETE CASCADE,
      CONSTRAINT fk_survey_responses_user FOREIGN KEY (respondent_user_id) REFERENCES users(id) ON DELETE SET NULL,
      CONSTRAINT fk_survey_responses_department FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE SET NULL
    ) ${TABLE_OPTIONS}`,
    `CREATE TABLE survey_answers (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      response_id INT UNSIGNED NOT NULL,
      question_id INT UNSIGNED NOT NULL,
      value_number DECIMAL(6,2) NULL,
      value_text TEXT NULL,
      value_options JSON NULL,
      KEY idx_survey_answers_question (question_id),
      CONSTRAINT fk_survey_answers_response FOREIGN KEY (response_id) REFERENCES survey_responses(id) ON DELETE CASCADE,
      CONSTRAINT fk_survey_answers_question FOREIGN KEY (question_id) REFERENCES survey_questions(id) ON DELETE CASCADE
    ) ${TABLE_OPTIONS}`,
    `CREATE TABLE kudos (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      from_employee_id INT UNSIGNED NOT NULL,
      to_employee_id INT UNSIGNED NOT NULL,
      message VARCHAR(1000) NOT NULL,
      value_tag ENUM('teamwork','customer','innovation','ownership','helpful') NOT NULL DEFAULT 'helpful',
      is_public TINYINT(1) NOT NULL DEFAULT 1,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      KEY idx_kudos_created (created_at),
      KEY idx_kudos_to (to_employee_id, created_at),
      CONSTRAINT fk_kudos_from FOREIGN KEY (from_employee_id) REFERENCES employees(id) ON DELETE CASCADE,
      CONSTRAINT fk_kudos_to FOREIGN KEY (to_employee_id) REFERENCES employees(id) ON DELETE CASCADE
    ) ${TABLE_OPTIONS}`,
    `CREATE TABLE kudos_reactions (
      kudos_id INT UNSIGNED NOT NULL,
      user_id INT UNSIGNED NOT NULL,
      emoji VARCHAR(16) NOT NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (kudos_id, user_id, emoji),
      CONSTRAINT fk_kudos_reactions_kudos FOREIGN KEY (kudos_id) REFERENCES kudos(id) ON DELETE CASCADE,
      CONSTRAINT fk_kudos_reactions_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ${TABLE_OPTIONS}`,
    `CREATE TABLE anonymous_feedback (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      category ENUM('suggestion','complaint','question','other') NOT NULL DEFAULT 'suggestion',
      content TEXT NOT NULL,
      department_id INT UNSIGNED NULL COMMENT 'Phong ban lien quan (nguoi gui tu chon, khong phai phong ban cua ho)',
      status ENUM('new','in_review','resolved') NOT NULL DEFAULT 'new',
      hr_reply TEXT NULL,
      replied_at DATETIME NULL,
      tracking_code CHAR(12) NOT NULL COMMENT 'Ma tra cuu phan hoi; KHONG luu nguoi gui / IP',
      ${TIMESTAMPS},
      UNIQUE KEY uq_feedback_tracking (tracking_code),
      KEY idx_feedback_status (status),
      CONSTRAINT fk_feedback_department FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE SET NULL
    ) ${TABLE_OPTIONS}`,
  ],
  down: [
    'DROP TABLE IF EXISTS anonymous_feedback',
    'DROP TABLE IF EXISTS kudos_reactions',
    'DROP TABLE IF EXISTS kudos',
    'DROP TABLE IF EXISTS survey_answers',
    'DROP TABLE IF EXISTS survey_responses',
    'DROP TABLE IF EXISTS survey_participation',
    'DROP TABLE IF EXISTS survey_questions',
    'DROP TABLE IF EXISTS surveys',
  ],
};

export default migration;
