# Dữ liệu mẫu bổ sung

Mỗi file `NNN_ten.ts` trong thư mục này `export default async function (conn: Connection): Promise<void>`
và được `npm run db:seed` chạy tự động (theo thứ tự tên file) **sau** dữ liệu mẫu chính, trong cùng transaction.
Hàm tự truy vấn id cần dùng (theo mã nhân viên, email người dùng...).
