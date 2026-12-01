# HRM – Hệ thống Quản lý Nhân sự

Ứng dụng quản lý nhân sự toàn diện viết bằng **Next.js 16 (App Router) + TypeScript (strict) + MySQL 8**.

## Chức năng

| Nhóm | Chức năng |
|---|---|
| **Nhân sự** | Hồ sơ nhân viên (thông tin cá nhân, CCCD, MST, BHXH, ngân hàng, liên hệ khẩn cấp), người phụ thuộc, tài liệu hồ sơ, quá trình công tác (tự ghi khi điều chuyển/thăng chức/đổi lương), xuất CSV |
| **Tổ chức** | Phòng ban hiển thị dạng bảng và dạng cây (sơ đồ tổ chức, tổng nhân sự gồm phòng ban con), chức vụ (cấp bậc, khung lương) |
| **Hợp đồng** | Hợp đồng lao động các loại, cảnh báo sắp hết hạn, chấm dứt, đồng bộ lương vào hồ sơ |
| **Nghỉ việc** | Đơn xin nghỉ việc, duyệt, bàn giao, hoàn tất offboarding (khóa tài khoản) |
| **Chấm công** | Check-in/check-out trên web, ca làm việc, phân ca, tính đi muộn/về sớm/số công, bảng công tháng, giải trình công, ngày lễ |
| **Nghỉ phép** | Loại nghỉ phép, quỹ phép năm (khởi tạo theo thâm niên, chuyển phép), đơn nghỉ (nửa ngày), duyệt nhiều cấp |
| **Tăng ca** | Đăng ký OT theo hệ số ngày thường/nghỉ/lễ/đêm, phê duyệt |
| **Lương** | Kỳ lương, tính lương tự động (ngày công, phép, lễ, OT, phụ cấp, thưởng/phạt, tạm ứng), BHXH/BHYT/BHTN, thuế TNCN theo từng nhân viên (lũy tiến / khấu trừ 10% cho CTV & HĐ dưới 3 tháng / không khấu trừ khi có cam kết 08), giảm trừ gia cảnh, đoàn phí công đoàn theo đoàn viên (có trần), điều chỉnh thủ công cộng/trừ từng nhân viên (giữ khi tính lại), phiếu lương, duyệt, chi trả, xuất danh sách chuyển khoản |
| **Phụ cấp / Khen thưởng** | Loại phụ cấp (chịu thuế, mức miễn thuế, đóng BH), phụ cấp theo nhân viên, khen thưởng – kỷ luật đưa vào lương |
| **Tài chính** | Đề nghị thanh toán chi phí (kèm chứng từ), tạm ứng lương, ngân sách phòng ban (theo dõi % sử dụng), sổ thu chi, báo cáo tài chính |
| **Tài sản** | Danh mục, tài sản, cấp phát/thu hồi, lịch sử, khấu hao đường thẳng |
| **Tuyển dụng** | Tin tuyển dụng, ứng viên (pipeline/kanban), lịch phỏng vấn, chuyển ứng viên thành nhân viên |
| **Đánh giá** | Kỳ đánh giá, mục tiêu KPI, tự đánh giá → quản lý đánh giá → chốt điểm & xếp loại |
| **Đào tạo** | Khóa học, đăng ký, kết quả, chứng chỉ, chi phí |
| **Phân quyền** | Vai trò hệ thống + vai trò tùy chỉnh, ma trận quyền theo chức năng × hành động (Truy cập / Xem toàn bộ / Duyệt cấp dưới / Quản lý), có hiệu lực ngay, khôi phục mặc định |
| **Bảng điều khiển** | Gộp báo cáo: khối thống kê theo quyền (cá nhân, nhóm của quản lý, nhân sự, lương & tài chính, quản trị hệ thống) và biểu đồ phân tích (cơ cấu, biến động, chi phí lương, chuyên cần, đơn từ, hoạt động hệ thống) |
| **Khác** | Thông báo nội bộ theo phòng ban, thông báo cá nhân, nhật ký hệ thống (audit log), cấu hình hệ thống; sidebar thu gọn được |
| **Phê duyệt** | Luồng duyệt nhiều cấp cấu hình được (theo số ngày / số tiền), ủy quyền khi vắng mặt, hộp duyệt tập trung, duyệt hàng loạt, dòng thời gian duyệt |
| **Nghỉ phép mở rộng** | Lịch nghỉ của nhóm, nghỉ bù từ tăng ca ngày nghỉ, đơn công tác (tính công khi tính lương) |
| **Lương mở rộng** | Phiếu lương PDF + gửi email, file chuyển khoản theo ngân hàng, thang bảng lương, thưởng tháng 13 / KPI / hoa hồng, quyết toán thuế TNCN, báo cáo tăng giảm BHXH; duyệt lương tự khóa sổ chấm công |
| **Hợp đồng & văn bản** | Mẫu văn bản có trường tự điền, xuất Word/PDF, ký điện tử nội bộ (chữ ký tay + mã băm) |
| **Tiếp nhận / nghỉ việc** | Checklist onboarding / offboarding tự tạo, đánh giá thử việc (quản lý → nhân sự) |
| **Tự phục vụ** | Nhân viên đề nghị cập nhật hồ sơ (nhân sự duyệt từng mục), danh bạ, sơ đồ tổ chức |
| **Báo cáo** | Xuất Excel / PDF cho 26 bộ dữ liệu, báo cáo tự tạo lưu bộ lọc và chia sẻ, nhập Excel (nhân viên, chấm công, phụ cấp) có xem trước |
| **Gắn kết & văn hóa** | Bảng tin nội bộ (tự chúc mừng sinh nhật / kỷ niệm), nhân viên của tháng, điểm thưởng & đổi quà, ghi nhận đồng nghiệp, khảo sát eNPS, hộp thư góp ý ẩn danh |
| **Trải nghiệm** | Thông báo tức thời, cài như ứng dụng (PWA) + thông báo đẩy, bảng lệnh Ctrl+K & tìm kiếm toàn hệ thống, kéo-thả Kanban tuyển dụng & lịch ca, giao diện Sáng / Tối / Theo hệ thống, màu chủ đạo, song ngữ Việt / Anh, tour hướng dẫn theo vai trò |
| **Bảo mật & vận hành** | Khóa tài khoản khi sai mật khẩu, chính sách mật khẩu, xác thực 2 bước (TOTP), quên mật khẩu qua email, đăng xuất mọi thiết bị, email thông báo, tác vụ tự động định kỳ, test tự động |

## Cài đặt

```bash
npm install
cp .env.example .env      # sửa thông tin MySQL + AUTH_SECRET
npm run db:migrate        # tạo bảng (tự tạo database nếu chưa có)
npm run db:seed           # dữ liệu mẫu
npm run dev               # http://localhost:3000
npm test                  # chạy test tự động
```

Biến môi trường tùy chọn (xem `.env.example`):

| Biến | Dùng cho |
|---|---|
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`, `APP_URL` | Gửi email thật. Bỏ trống thì email chỉ được lưu, xem tại *Quản trị hệ thống → Email hệ thống* |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Thông báo đẩy (PWA). Tạo khóa: `npx tsx scripts/generate-vapid.ts` |
| `JOBS_DISABLED=true` | Tắt tác vụ tự động chạy trong tiến trình web |

> **Xác thực 2 bước:** mặc định vai trò Quản trị và Kế toán **bắt buộc** bật 2FA ở lần đăng nhập đầu (cần ứng dụng Google / Microsoft Authenticator).
> Muốn tắt khi demo: *Cấu hình → Bảo mật đăng nhập → Vai trò bắt buộc 2FA* để trống.

### Tài khoản mẫu

| Email | Mật khẩu | Vai trò |
|---|---|---|
| admin@hrm.local | Admin@123 | Quản trị hệ thống |
| hr@hrm.local | Hrm@12345 | Nhân sự |
| ketoan@hrm.local | Hrm@12345 | Kế toán |
| quanly@hrm.local | Hrm@12345 | Quản lý (Trưởng phòng CNTT) |
| nhanvien@hrm.local | Hrm@12345 | Nhân viên |

## Migration

Mỗi migration là một file TypeScript trong `database/migrations/` gồm `up` và `down`:

```bash
npm run db:migrate              # chạy migration chưa chạy
npm run db:rollback             # hoàn tác batch gần nhất
npm run db:rollback -- --all    # hoàn tác toàn bộ
npm run db:status               # xem trạng thái
npm run db:fresh                # xóa sạch bảng và chạy lại từ đầu
npm run db:make -- ten_migration  # tạo file migration mới
```

| # | Bảng |
|---|---|
| 001 | users |
| 002–004 | departments, positions, employees |
| 005 | employee_dependents, employee_documents, employee_job_histories |
| 006 | contracts |
| 007–009 | work_shifts, shift_assignments, holidays, attendance_records, attendance_adjustments |
| 010–011 | leave_types, leave_balances, leave_requests, overtime_requests |
| 012–014 | allowance_types, employee_allowances, payroll_periods, payslips, payslip_items, rewards_disciplines |
| 015 | expense_categories, expense_claims, salary_advances, department_budgets, finance_transactions |
| 016 | job_postings, candidates, interviews |
| 017 | review_cycles, performance_goals, performance_reviews |
| 018 | training_courses, training_enrollments |
| 019 | asset_categories, assets, asset_assignments |
| 020–024 | announcements, notifications, audit_logs, system_settings, resignation_requests |
| 025 | employees.pit_method / is_union_member, payslips.pit_method / other_earnings, payroll_adjustments |
| 026 | roles, role_permissions; users.role tham chiếu roles.code |
| 027 | email_outbox; quyền mặc định các module đợt 2 |
| 028–029 | bảo mật đăng nhập (khóa tài khoản, 2FA, phiên), password_reset_tokens, user_notification_settings, scheduled_job_runs |
| 030–031 | import_jobs, attendance_locks, saved_reports |
| 032–033 | approval_workflows / steps / requests / actions / delegations; business_trips, nghỉ bù |
| 034–035 | salary_grades, email phiếu lương; bonus_batches, bonus_items |
| 036–037 | document_templates, generated_documents; checklist_*, probation_reviews |
| 038–039 | profile_change_requests; surveys, kudos, anonymous_feedback |
| 040–041 | user_tour_progress; quyền module đợt 3, cấu hình giao diện |
| 042–043 | social_posts / comments / reactions, eom_campaigns / votes; points_ledger, reward_items, reward_redemptions |
| 044–045 | push_subscriptions; màu ca làm việc & lịch ca theo ngày |

## Cấu trúc mã nguồn

```
database/            migration runner, migrations, seed
src/
  types/             interface + enum + nhãn hiển thị cho mọi đối tượng
  validations/       schema zod cho dữ liệu đầu vào (kiểu Input suy ra từ schema)
  services/          nghiệp vụ + truy vấn SQL (chỉ chạy phía server)
  lib/               db (pool mysql2), auth/session (JWT cookie), phân quyền, API helper, tính lương...
  components/ui/     DataTable, EntityForm, FilterBar, Pagination, Badge, ActionButton...
  app/(app)/         các trang giao diện (Server Components)
  app/api/           REST API (Route Handlers)
  proxy.ts           chặn truy cập khi chưa đăng nhập
```

## Phân quyền

Quản lý tại trang **Hệ thống → Phân quyền** (`/roles`). Mỗi vai trò có một ma trận quyền
theo từng chức năng với 4 hành động:

| Hành động | Ý nghĩa |
|---|---|
| Truy cập (`view`) | Vào được chức năng; dữ liệu cá nhân chỉ thấy của chính mình |
| Xem toàn bộ (`view_all`) | Xem dữ liệu của mọi nhân viên nhưng không sửa |
| Duyệt / cấp dưới (`approve`) | Phê duyệt và xem dữ liệu nhân viên cấp dưới (trực tiếp hoặc thuộc phòng ban mình làm trưởng phòng) |
| Quản lý (`manage`) | Thêm, sửa, xóa, xem toàn bộ |

- 5 vai trò hệ thống (`admin`, `hr`, `accountant`, `manager`, `employee`) không xóa được, có thể chỉnh quyền và khôi phục mặc định.
- Có thể tạo vai trò tùy chỉnh (sao chép quyền từ vai trò có sẵn).
- `admin` luôn có toàn quyền; chỉ `admin` mới được cấp/thu hồi vai trò `admin`.
- Thay đổi quyền có hiệu lực ngay, không cần đăng nhập lại. Quyền mặc định nằm ở
  [src/lib/permissions.ts](src/lib/permissions.ts).

## Lưu ý về tính lương

Các tham số (giảm trừ gia cảnh 15,5 triệu / 6,2 triệu, lương cơ sở, lương tối thiểu vùng,
tỷ lệ bảo hiểm, biểu thuế lũy tiến) được lưu trong bảng `system_settings` và sửa tại trang
**Cấu hình**. Hãy đối chiếu với quy định hiện hành trước khi dùng cho bảng lương thật.
