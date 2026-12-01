import { TABLE_OPTIONS, type Migration } from '../types';

const migration: Migration = {
  description: 'Tao bang tin noi bo (social_posts, comments, reactions) va binh chon nhan vien cua thang (eom_*)',
  up: [
    `CREATE TABLE social_posts (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      author_user_id INT UNSIGNED NULL COMMENT 'NULL = bai viet he thong',
      author_employee_id INT UNSIGNED NULL,
      post_type ENUM('post','birthday','anniversary','welcome','employee_of_month','announcement') NOT NULL DEFAULT 'post',
      content TEXT NOT NULL,
      image_url VARCHAR(500) NULL,
      target_department_id INT UNSIGNED NULL COMMENT 'NULL = toan cong ty',
      subject_employee_id INT UNSIGNED NULL COMMENT 'Nguoi duoc chuc mung / vinh danh',
      celebration_key VARCHAR(80) NULL COMMENT 'Khoa chong tao trung bai chuc mung tu dong',
      is_pinned TINYINT(1) NOT NULL DEFAULT 0,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      deleted_at DATETIME NULL,
      UNIQUE KEY uq_social_posts_celebration (celebration_key),
      KEY idx_social_posts_feed (deleted_at, is_pinned, id),
      KEY idx_social_posts_dept (target_department_id),
      CONSTRAINT fk_social_posts_author FOREIGN KEY (author_user_id) REFERENCES users(id) ON DELETE SET NULL,
      CONSTRAINT fk_social_posts_author_emp FOREIGN KEY (author_employee_id) REFERENCES employees(id) ON DELETE SET NULL,
      CONSTRAINT fk_social_posts_dept FOREIGN KEY (target_department_id) REFERENCES departments(id) ON DELETE SET NULL,
      CONSTRAINT fk_social_posts_subject FOREIGN KEY (subject_employee_id) REFERENCES employees(id) ON DELETE SET NULL
    ) ${TABLE_OPTIONS}`,
    `CREATE TABLE social_comments (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      post_id INT UNSIGNED NOT NULL,
      user_id INT UNSIGNED NOT NULL,
      content VARCHAR(1000) NOT NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      deleted_at DATETIME NULL,
      KEY idx_social_comments_post (post_id, id),
      CONSTRAINT fk_social_comments_post FOREIGN KEY (post_id) REFERENCES social_posts(id) ON DELETE CASCADE,
      CONSTRAINT fk_social_comments_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ${TABLE_OPTIONS}`,
    `CREATE TABLE social_reactions (
      post_id INT UNSIGNED NOT NULL,
      user_id INT UNSIGNED NOT NULL,
      reaction ENUM('like','love','celebrate','clap') NOT NULL DEFAULT 'like',
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (post_id, user_id),
      CONSTRAINT fk_social_reactions_post FOREIGN KEY (post_id) REFERENCES social_posts(id) ON DELETE CASCADE,
      CONSTRAINT fk_social_reactions_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ${TABLE_OPTIONS}`,
    `CREATE TABLE eom_campaigns (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      year SMALLINT UNSIGNED NOT NULL,
      month TINYINT UNSIGNED NOT NULL,
      status ENUM('nominating','voting','closed') NOT NULL DEFAULT 'voting',
      opens_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      closes_at DATETIME NULL,
      winner_employee_id INT UNSIGNED NULL,
      winner_reason VARCHAR(500) NULL,
      announced_post_id INT UNSIGNED NULL,
      created_by INT UNSIGNED NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uq_eom_campaign_month (year, month),
      CONSTRAINT fk_eom_winner FOREIGN KEY (winner_employee_id) REFERENCES employees(id) ON DELETE SET NULL,
      CONSTRAINT fk_eom_post FOREIGN KEY (announced_post_id) REFERENCES social_posts(id) ON DELETE SET NULL,
      CONSTRAINT fk_eom_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    ) ${TABLE_OPTIONS}`,
    `CREATE TABLE eom_votes (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      campaign_id INT UNSIGNED NOT NULL,
      voter_user_id INT UNSIGNED NOT NULL,
      nominee_employee_id INT UNSIGNED NOT NULL,
      reason VARCHAR(500) NOT NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uq_eom_vote (campaign_id, voter_user_id),
      KEY idx_eom_votes_nominee (campaign_id, nominee_employee_id),
      CONSTRAINT fk_eom_votes_campaign FOREIGN KEY (campaign_id) REFERENCES eom_campaigns(id) ON DELETE CASCADE,
      CONSTRAINT fk_eom_votes_voter FOREIGN KEY (voter_user_id) REFERENCES users(id) ON DELETE CASCADE,
      CONSTRAINT fk_eom_votes_nominee FOREIGN KEY (nominee_employee_id) REFERENCES employees(id) ON DELETE CASCADE
    ) ${TABLE_OPTIONS}`,
    `INSERT IGNORE INTO system_settings (setting_key, setting_value, value_type, group_name, label, description) VALUES
      ('social.show_live_results', 'false', 'boolean', 'social', 'Hiện kết quả bình chọn trực tiếp cho mọi người',
       'Tắt: chỉ Nhân sự xem được kết quả khi đang bình chọn; mọi người xem sau khi kết thúc'),
      ('social.celebration_posts', 'true', 'boolean', 'social', 'Tự đăng lời chúc sinh nhật / kỷ niệm ngày vào làm', NULL)`,
  ],
  down: [
    "DELETE FROM system_settings WHERE setting_key IN ('social.show_live_results','social.celebration_posts')",
    'DROP TABLE IF EXISTS eom_votes',
    'DROP TABLE IF EXISTS eom_campaigns',
    'DROP TABLE IF EXISTS social_reactions',
    'DROP TABLE IF EXISTS social_comments',
    'DROP TABLE IF EXISTS social_posts',
  ],
};

export default migration;
