import { TABLE_OPTIONS, TIMESTAMPS, type Migration } from '../types';

const migration: Migration = {
  description: 'Mau van ban (hop dong, quyet dinh...) va van ban da tao kem chu ky dien tu noi bo',
  up: [
    `CREATE TABLE document_templates (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      code VARCHAR(50) NOT NULL,
      name VARCHAR(200) NOT NULL,
      doc_type ENUM('labor_contract','probation_contract','appendix','decision','certificate','other') NOT NULL DEFAULT 'other',
      body_html MEDIUMTEXT NOT NULL COMMENT 'HTML da loc theo danh sach the cho phep, co truong tron {{...}}',
      description VARCHAR(500) NULL,
      is_active TINYINT(1) NOT NULL DEFAULT 1,
      ${TIMESTAMPS},
      UNIQUE KEY uq_document_templates_code (code)
    ) ${TABLE_OPTIONS}`,
    `CREATE TABLE generated_documents (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      template_id INT UNSIGNED NULL,
      employee_id INT UNSIGNED NOT NULL,
      contract_id INT UNSIGNED NULL,
      title VARCHAR(255) NOT NULL,
      rendered_html MEDIUMTEXT NOT NULL,
      status ENUM('draft','pending_signature','signed','cancelled') NOT NULL DEFAULT 'draft',
      created_by INT UNSIGNED NULL,
      sent_at DATETIME NULL,
      signed_at DATETIME NULL,
      signer_name VARCHAR(150) NULL,
      signature_image MEDIUMTEXT NULL COMMENT 'Anh chu ky PNG dang data URL',
      signer_ip VARCHAR(45) NULL,
      document_hash CHAR(64) NULL COMMENT 'SHA-256 cua rendered_html tai thoi diem ky',
      ${TIMESTAMPS},
      KEY idx_generated_documents_employee (employee_id),
      KEY idx_generated_documents_contract (contract_id),
      KEY idx_generated_documents_status (status),
      CONSTRAINT fk_generated_documents_template FOREIGN KEY (template_id) REFERENCES document_templates(id) ON DELETE SET NULL,
      CONSTRAINT fk_generated_documents_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
      CONSTRAINT fk_generated_documents_contract FOREIGN KEY (contract_id) REFERENCES contracts(id) ON DELETE SET NULL,
      CONSTRAINT fk_generated_documents_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    ) ${TABLE_OPTIONS}`,
  ],
  down: ['DROP TABLE IF EXISTS generated_documents', 'DROP TABLE IF EXISTS document_templates'],
};

export default migration;
