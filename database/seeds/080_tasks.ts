/**
 * Du lieu mau module Cong viec: viec cua phong CNTT, HCNS, Ke toan o du 4 cot kanban
 * (Chua thuc hien / Dang thuc hien / Nghiem thu / Hoan thanh), kem checklist, binh luan, lich su.
 */
import type { Connection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';

function pad(n: number): string {
  return String(n).padStart(2, '0');
}
function isoDays(n: number): string {
  const d = new Date(Date.now() + n * 86400000);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
function at(n: number, time = '09:00:00'): string {
  return `${isoDays(n)} ${time}`;
}

interface SeedTask {
  title: string;
  description: string;
  status: 'todo' | 'in_progress' | 'review' | 'done';
  priority: 'low' | 'medium' | 'high' | 'urgent';
  /** Ma nhan vien thuc hien / giao viec */
  assignee: string;
  reporter: string;
  start: number | null;
  due: number | null;
  progress: number;
  checklist?: [string, boolean][];
  comments?: [string, string][];
}

export default async function seedTasks(conn: Connection): Promise<void> {
  const [empRows] = await conn.query<RowDataPacket[]>(
    'SELECT e.id, e.employee_code, e.department_id, d.name AS dept FROM employees e LEFT JOIN departments d ON d.id = e.department_id ORDER BY e.id',
  );
  const [userRows] = await conn.query<RowDataPacket[]>('SELECT id, employee_id FROM users');
  const empId = (code: string): number | null => Number(empRows.find((r) => r.employee_code === code)?.id ?? 0) || null;
  const userOf = (code: string): number | null => {
    const eid = empId(code);
    return Number(userRows.find((u) => Number(u.employee_id) === eid)?.id ?? 0) || null;
  };
  // Nhan vien CNTT (ngoai truong phong) de giao viec
  const itStaff = empRows.filter((r) => r.dept === 'Công nghệ thông tin' && !['NV0004', 'NV0007'].includes(String(r.employee_code))).map((r) => String(r.employee_code));
  const dev1 = itStaff[0] ?? 'NV0004';
  const dev2 = itStaff[1] ?? dev1;
  // Nhan vien mau (tai khoan nhanvien@hrm.local)
  const huy = empId('NV0007') ? 'NV0007' : dev1;

  const tasks: SeedTask[] = [
    {
      title: 'Nâng cấp hệ thống chấm công lên phiên bản mới',
      description: 'Cập nhật module chấm công, kiểm tra tương thích dữ liệu cũ và hướng dẫn nhân viên sử dụng.\nTiêu chí nghiệm thu: chấm công vào / ra ổn định, báo cáo tháng khớp số liệu.',
      status: 'in_progress',
      priority: 'high',
      assignee: huy,
      reporter: 'NV0004',
      start: -6,
      due: 4,
      progress: 60,
      checklist: [
        ['Sao lưu dữ liệu chấm công', true],
        ['Cài đặt bản cập nhật trên môi trường thử', true],
        ['Kiểm thử chấm công vào / ra', true],
        ['Đối soát báo cáo công tháng', false],
        ['Gửi hướng dẫn cho nhân viên', false],
      ],
      comments: [
        ['NV0004', 'Ưu tiên hoàn thành trước kỳ chốt công nhé.'],
        [huy, 'Đã xong phần kiểm thử, đang đối soát báo cáo tháng.'],
      ],
    },
    {
      title: 'Cấp tài khoản email cho nhân viên mới',
      description: 'Tạo email, thêm vào nhóm phòng ban và cấp quyền hệ thống nội bộ cho 3 nhân viên mới.',
      status: 'review',
      priority: 'medium',
      assignee: dev1,
      reporter: 'NV0004',
      start: -3,
      due: 1,
      progress: 100,
      checklist: [
        ['Tạo email', true],
        ['Thêm vào nhóm phòng ban', true],
        ['Cấp quyền hệ thống nội bộ', true],
      ],
      comments: [[dev1, 'Em đã hoàn thành, nhờ anh kiểm tra giúp ạ.']],
    },
    {
      title: 'Rà soát bản quyền phần mềm năm 2027',
      description: 'Thống kê phần mềm đang dùng, hạn bản quyền và đề xuất ngân sách gia hạn.',
      status: 'todo',
      priority: 'medium',
      assignee: dev2,
      reporter: 'NV0004',
      start: 2,
      due: 14,
      progress: 0,
    },
    {
      title: 'Khắc phục sự cố mạng tầng 3',
      description: 'Wi-Fi tầng 3 chập chờn, kiểm tra bộ phát và cấu hình lại kênh.',
      status: 'todo',
      priority: 'urgent',
      assignee: huy,
      reporter: 'NV0004',
      start: 0,
      due: -1,
      progress: 0,
    },
    {
      title: 'Triển khai sao lưu dữ liệu tự động hằng tuần',
      description: 'Thiết lập lịch sao lưu và kiểm tra khôi phục.',
      status: 'done',
      priority: 'high',
      assignee: dev1,
      reporter: 'NV0004',
      start: -20,
      due: -8,
      progress: 100,
      checklist: [
        ['Cấu hình lịch sao lưu', true],
        ['Thử khôi phục', true],
      ],
    },
    {
      title: 'Tổ chức đào tạo hội nhập tháng này',
      description: 'Chuẩn bị tài liệu, phòng họp và lịch đào tạo hội nhập cho nhân viên mới.',
      status: 'in_progress',
      priority: 'medium',
      assignee: 'NV0005',
      reporter: 'NV0002',
      start: -2,
      due: 6,
      progress: 40,
      checklist: [
        ['Chuẩn bị tài liệu', true],
        ['Đặt phòng họp', true],
        ['Gửi lịch cho nhân viên mới', false],
        ['Thu phiếu đánh giá', false],
      ],
    },
    {
      title: 'Cập nhật nội quy lao động 2027',
      description: 'Rà soát nội quy theo quy định mới và trình Ban Giám đốc.',
      status: 'review',
      priority: 'high',
      assignee: 'NV0002',
      reporter: 'NV0001',
      start: -10,
      due: 2,
      progress: 90,
    },
    {
      title: 'Đối soát công nợ nhà cung cấp quý 4',
      description: 'Đối chiếu công nợ, gửi biên bản xác nhận.',
      status: 'in_progress',
      priority: 'medium',
      assignee: 'NV0006',
      reporter: 'NV0003',
      start: -5,
      due: 9,
      progress: 30,
    },
    {
      title: 'Lập kế hoạch ngân sách phòng ban năm 2027',
      description: 'Tổng hợp đề xuất ngân sách từ các phòng ban.',
      status: 'todo',
      priority: 'high',
      assignee: 'NV0003',
      reporter: 'NV0001',
      start: 3,
      due: 20,
      progress: 0,
    },
  ];

  let order = 0;
  for (const t of tasks) {
    const assignee = empId(t.assignee);
    const reporter = empId(t.reporter);
    if (!assignee || !reporter) continue;
    const [res] = await conn.query<ResultSetHeader>(
      `INSERT INTO tasks (title, description, status, priority, assignee_id, reporter_id, created_by, start_date, due_date, progress, sort_order, completed_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        t.title,
        t.description,
        t.status,
        t.priority,
        assignee,
        reporter,
        userOf(t.reporter),
        t.start === null ? null : isoDays(t.start),
        t.due === null ? null : isoDays(t.due),
        t.progress,
        order++,
        t.status === 'done' ? at(t.due ?? 0, '17:00:00') : null,
        at(t.start ?? -1, '08:30:00'),
      ],
    );
    const taskId = res.insertId;
    let i = 0;
    for (const [content, done] of t.checklist ?? []) {
      await conn.query('INSERT INTO task_checklist_items (task_id, content, is_done, sort_order) VALUES (?, ?, ?, ?)', [taskId, content, done ? 1 : 0, ++i]);
    }
    let h = 9;
    for (const [code, content] of t.comments ?? []) {
      await conn.query('INSERT INTO task_comments (task_id, user_id, content, created_at) VALUES (?, ?, ?, ?)', [taskId, userOf(code), content, at(-1, `${pad(h++)}:15:00`)]);
    }
    await conn.query('INSERT INTO task_activities (task_id, user_id, action, detail, created_at) VALUES (?, ?, ?, ?, ?)', [
      taskId,
      userOf(t.reporter),
      'created',
      'Tạo công việc và giao việc',
      at(t.start ?? -1, '08:30:00'),
    ]);
    if (t.status !== 'todo') {
      await conn.query('INSERT INTO task_activities (task_id, user_id, action, detail, created_at) VALUES (?, ?, ?, ?, ?)', [
        taskId,
        userOf(t.assignee),
        'status',
        t.status === 'in_progress' ? 'Chưa thực hiện → Đang thực hiện' : t.status === 'review' ? 'Đang thực hiện → Nghiệm thu' : 'Nghiệm thu → Hoàn thành',
        at(-1, '10:00:00'),
      ]);
    }
  }
}
