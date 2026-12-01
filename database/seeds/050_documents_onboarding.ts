/**
 * Du lieu mau: mau van ban (HDLD, HD thu viec, QD tang luong), mau checklist tiep nhan / nghi viec,
 * checklist cho nhan vien dang thu viec.
 */
import type { Connection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';

const HEADER = `<p style="text-align:center"><b>CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</b></p>
<p style="text-align:center"><b>Độc lập - Tự do - Hạnh phúc</b></p>
<p style="text-align:center">---------------</p>`;

const LABOR_CONTRACT = `${HEADER}
<h1 style="text-align:center">HỢP ĐỒNG LAO ĐỘNG</h1>
<p style="text-align:center">Số: {{contract.contract_no}}</p>
<p>Hôm nay, {{today_long}}, tại {{company.name}}, chúng tôi gồm:</p>
<h2>BÊN A: NGƯỜI SỬ DỤNG LAO ĐỘNG</h2>
<table>
  <tr><td>Tên đơn vị</td><td><b>{{company.name}}</b></td></tr>
  <tr><td>Địa chỉ</td><td>{{company.address}}</td></tr>
  <tr><td>Mã số thuế</td><td>{{company.tax_code}}</td></tr>
  <tr><td>Đại diện</td><td>{{company.representative}} - {{company.representative_position}}</td></tr>
</table>
<h2>BÊN B: NGƯỜI LAO ĐỘNG</h2>
<table>
  <tr><td>Họ và tên</td><td><b>{{employee.full_name}}</b></td></tr>
  <tr><td>Ngày sinh</td><td>{{employee.date_of_birth}}</td></tr>
  <tr><td>Số CCCD</td><td>{{employee.national_id}}, cấp ngày {{employee.national_id_issued_date}} tại {{employee.national_id_issued_place}}</td></tr>
  <tr><td>Địa chỉ</td><td>{{employee.current_address}}</td></tr>
</table>
<p>Hai bên thỏa thuận ký kết hợp đồng lao động với các điều khoản sau:</p>
<h2>Điều 1. Thời hạn và công việc</h2>
<ul>
  <li>Loại hợp đồng: {{contract.contract_type}}. Ngày bắt đầu: {{contract.start_date}}. Ngày kết thúc: {{contract.end_date}}.</li>
  <li>Chức danh: {{employee.position}} - {{employee.department}}.</li>
  <li>Công việc: {{contract.job_description}}</li>
  <li>Thời giờ làm việc: {{contract.working_hours_per_week}} giờ/tuần.</li>
</ul>
<h2>Điều 2. Tiền lương và chế độ</h2>
<ul>
  <li>Mức lương: <b>{{contract.base_salary}} đồng/tháng</b> (Bằng chữ: {{contract.base_salary_words}}).</li>
  <li>Lương đóng bảo hiểm: {{contract.insurance_salary}} đồng/tháng.</li>
  <li>Được tham gia BHXH, BHYT, BHTN và hưởng các chế độ theo quy định của pháp luật và quy chế công ty.</li>
</ul>
<h2>Điều 3. Quyền và nghĩa vụ</h2>
<p>Hai bên thực hiện đầy đủ quyền và nghĩa vụ theo Bộ luật Lao động và nội quy lao động của công ty.</p>
<h2>Điều 4. Điều khoản thi hành</h2>
<p>Hợp đồng được lập thành 02 bản có giá trị như nhau, mỗi bên giữ 01 bản.</p>
<table>
  <tr><th>NGƯỜI LAO ĐỘNG</th><th>NGƯỜI SỬ DỤNG LAO ĐỘNG</th></tr>
  <tr><td style="text-align:center">{{employee.full_name}}</td><td style="text-align:center">{{company.representative}}</td></tr>
</table>`;

const PROBATION_CONTRACT = `${HEADER}
<h1 style="text-align:center">HỢP ĐỒNG THỬ VIỆC</h1>
<p style="text-align:center">Số: {{contract.contract_no}}</p>
<p>Hôm nay, {{today_long}}, {{company.name}} (đại diện: {{company.representative}}) và Ông/Bà <b>{{employee.full_name}}</b>,
sinh ngày {{employee.date_of_birth}}, CCCD số {{employee.national_id}}, thỏa thuận thử việc như sau:</p>
<ol>
  <li>Vị trí thử việc: {{employee.position}} tại {{employee.department}}.</li>
  <li>Thời gian thử việc: từ {{contract.start_date}} đến {{contract.end_date}}.</li>
  <li>Lương thử việc: {{contract.base_salary}} đồng/tháng (bằng {{contract.salary_rate}}% mức lương chính thức).</li>
  <li>Kết thúc thời gian thử việc, người quản lý trực tiếp đánh giá; nếu đạt yêu cầu, hai bên ký hợp đồng lao động.</li>
</ol>
<p>Hợp đồng lập thành 02 bản, mỗi bên giữ 01 bản.</p>`;

const SALARY_DECISION = `<p><b>{{company.name}}</b></p>
<p>Số: ...../QĐ-NS</p>
<p style="text-align:right"><i>Ngày {{today}}</i></p>
<h1 style="text-align:center">QUYẾT ĐỊNH</h1>
<p style="text-align:center"><b>V/v điều chỉnh lương</b></p>
<p><b>GIÁM ĐỐC {{company.name}}</b></p>
<p>Căn cứ Bộ luật Lao động; căn cứ quy chế lương thưởng của công ty; xét kết quả làm việc của nhân viên,</p>
<p style="text-align:center"><b>QUYẾT ĐỊNH:</b></p>
<p><b>Điều 1.</b> Điều chỉnh mức lương cơ bản của Ông/Bà <b>{{employee.full_name}}</b> (mã NV {{employee.employee_code}}),
chức vụ {{employee.position}}, {{employee.department}}, lên mức <b>{{employee.base_salary}} đồng/tháng</b>
({{employee.base_salary_words}}).</p>
<p><b>Điều 2.</b> Quyết định có hiệu lực kể từ ngày ký. Phòng Hành chính - Nhân sự, Kế toán và Ông/Bà có tên tại Điều 1 chịu trách nhiệm thi hành.</p>
<p style="text-align:right"><b>{{company.representative_position}}</b></p>
<p style="text-align:right">{{company.representative}}</p>`;

type ItemRow = [title: string, assignee: string, offset: number, description: string | null];

const ONBOARDING_ITEMS: ItemRow[] = [
  ['Chuẩn bị chỗ ngồi, bàn ghế, thẻ ra vào', 'hr', -2, null],
  ['Cấp máy tính, email công ty và tài khoản HRM', 'it', -1, 'Tạo tài khoản và gửi thông tin đăng nhập cho nhân viên'],
  ['Thu hồ sơ: CCCD, bằng cấp, sơ yếu lý lịch, ảnh 3x4, giấy khám sức khỏe', 'hr', 0, null],
  ['Ký hợp đồng thử việc', 'hr', 0, null],
  ['Giới thiệu nội quy, văn hóa công ty và đồng nghiệp', 'manager', 0, null],
  ['Cập nhật thông tin cá nhân, tài khoản ngân hàng, người phụ thuộc trên HRM', 'employee', 3, null],
  ['Đọc tài liệu hội nhập và hoàn thành khóa đào tạo bắt buộc', 'employee', 7, null],
  ['Giao mục tiêu công việc thời gian thử việc', 'manager', 7, null],
  ['Đăng ký mã số thuế / BHXH (nếu chưa có)', 'accountant', 14, null],
];

const OFFBOARDING_ITEMS: ItemRow[] = [
  ['Bàn giao công việc, tài liệu cho người tiếp nhận', 'employee', -5, null],
  ['Xác nhận hoàn tất bàn giao công việc', 'manager', -2, null],
  ['Thu hồi tài sản công ty (laptop, thẻ, đồng phục...)', 'hr', 0, 'Đối chiếu danh sách tài sản đang cấp phát trên HRM'],
  ['Khóa email, tài khoản hệ thống', 'it', 0, null],
  ['Quyết toán lương, phép năm còn lại, tạm ứng', 'accountant', 7, null],
  ['Chốt sổ BHXH, trả sổ và giấy tờ cho người lao động', 'hr', 14, null],
  ['Phỏng vấn nghỉ việc (exit interview)', 'hr', -1, null],
];

async function insertTemplate(conn: Connection, name: string, type: 'onboarding' | 'offboarding', items: ItemRow[]): Promise<number> {
  const [res] = await conn.query<ResultSetHeader>(
    'INSERT INTO checklist_templates (name, checklist_type, description, is_default, is_active) VALUES (?, ?, ?, 1, 1)',
    [name, type, type === 'onboarding' ? 'Áp dụng khi tiếp nhận nhân viên mới' : 'Áp dụng khi nhân viên nghỉ việc'],
  );
  for (const [i, [title, assignee, offset, desc]] of items.entries()) {
    await conn.query(
      'INSERT INTO checklist_template_items (template_id, title, description, assignee_type, due_offset_days, sort_order) VALUES (?, ?, ?, ?, ?, ?)',
      [res.insertId, title, desc, assignee, offset, i + 1],
    );
  }
  return res.insertId;
}

function addDays(date: string, days: number): string {
  const d = new Date(`${date.slice(0, 10)}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export default async function seed(conn: Connection): Promise<void> {
  const templates: [string, string, string, string, string][] = [
    ['HDLD_XDTH', 'Hợp đồng lao động xác định thời hạn', 'labor_contract', LABOR_CONTRACT, 'Mẫu HĐLĐ chuẩn, điền tự động từ hồ sơ và hợp đồng'],
    ['HD_THUVIEC', 'Hợp đồng thử việc', 'probation_contract', PROBATION_CONTRACT, 'Dùng cho nhân viên mới trong thời gian thử việc'],
    ['QD_TANGLUONG', 'Quyết định điều chỉnh lương', 'decision', SALARY_DECISION, 'Quyết định tăng lương theo lương cơ bản hiện tại'],
  ];
  for (const [code, name, type, body, desc] of templates) {
    await conn.query('INSERT INTO document_templates (code, name, doc_type, body_html, description, is_active) VALUES (?, ?, ?, ?, ?, 1)', [
      code,
      name,
      type,
      body,
      desc,
    ]);
  }

  const onboardingId = await insertTemplate(conn, 'Tiếp nhận nhân viên mới (chuẩn)', 'onboarding', ONBOARDING_ITEMS);
  await insertTemplate(conn, 'Nghỉ việc / bàn giao (chuẩn)', 'offboarding', OFFBOARDING_ITEMS);

  // Checklist cho nhan vien dang thu viec
  const [probation] = await conn.query<RowDataPacket[]>(
    `SELECT e.id, e.hire_date,
       (SELECT u.id FROM users u WHERE u.employee_id = e.id LIMIT 1) AS own_user,
       (SELECT u.id FROM users u WHERE u.employee_id = e.manager_id LIMIT 1) AS manager_user
     FROM employees e WHERE e.status = 'probation' AND e.deleted_at IS NULL`,
  );
  const today = new Date().toISOString().slice(0, 10);
  for (const emp of probation) {
    const hireDate = String(emp.hire_date).slice(0, 10);
    const [cl] = await conn.query<ResultSetHeader>(
      "INSERT INTO employee_checklists (employee_id, template_id, checklist_type, reference_date, status) VALUES (?, ?, 'onboarding', ?, 'in_progress')",
      [emp.id, onboardingId, hireDate],
    );
    for (const [i, [title, assignee, offset, desc]] of ONBOARDING_ITEMS.entries()) {
      const due = addDays(hireDate, offset);
      const assigneeUser = assignee === 'manager' ? emp.manager_user : assignee === 'employee' ? emp.own_user : null;
      // Viec da qua han tu lau coi nhu da xong (du lieu mau co tien do)
      const done = due < addDays(today, -5);
      await conn.query(
        `INSERT INTO employee_checklist_items (checklist_id, title, description, assignee_type, assignee_user_id, due_date, status, done_at, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [cl.insertId, title, desc, assignee, assigneeUser ?? null, due, done ? 'done' : 'pending', done ? `${due} 17:00:00` : null, i + 1],
      );
    }
  }
}
