/**
 * Du lieu mau engine cong thuc luong: bat cac thanh phan MAU cua "Phien ban mac dinh"
 * (migration 049 tao san o trang thai tat) de moi truong demo thay ngay ket qua tren phieu luong.
 * Chi ap dung cho CSDL demo (chay qua npm run db:seed), khong anh huong du lieu that.
 */
import type { Connection } from 'mysql2/promise';

export default async function seedPayrollFormulas(conn: Connection): Promise<void> {
  await conn.query(
    `UPDATE payroll_formula_components c
     JOIN payroll_formula_versions v ON v.id = c.version_id
     SET c.is_active = 1
     WHERE v.name = 'Phiên bản mặc định' AND c.code IN ('PC_THAM_NIEN', 'CHUYEN_CAN', 'PHAT_DI_MUON', 'TY_LE_CONG')`,
  );
  await conn.query(
    `UPDATE payroll_formula_versions SET note = 'Phiên bản mẫu cho môi trường demo: các thành phần có chữ "(mẫu)" minh họa cách cấu hình công thức.'
     WHERE name = 'Phiên bản mặc định'`,
  );
}
