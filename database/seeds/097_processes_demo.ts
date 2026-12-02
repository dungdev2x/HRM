/**
 * Du lieu mau module Quy trinh: 4 mau quy trinh va 6 phieu o cac trang thai khac nhau,
 * phan bo buoc dang xu ly cho cac tai khoan dang nhap nhanh:
 *   - admin (Giam doc): duyet tang luong (dang qua han)
 *   - hr: chuan bi ho so tiep nhan nhan vien moi
 *   - ketoan: kiem tra ngan sach de xuat mua sam
 *   - quanly (truong phong CNTT): cap tai khoan & thiet bi cho nhan vien moi
 *   - nhanvien: nguoi de xuat mua sam (1 phieu dang chay, 1 phieu bi tu choi)
 * Chi chay khi chua co mau quy trinh nao (chay lai an toan).
 */
import type { Connection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';

type Val = string | number | null;

function pad(n: number): string {
  return String(n).padStart(2, '0');
}
function ymd(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
/** Ngay hom nay + n ngay (lich) */
function day(n: number): string {
  return ymd(new Date(Date.now() + n * 86400000));
}
function at(n: number, time = '09:00:00'): string {
  return `${day(n)} ${time}`;
}

async function insert(conn: Connection, table: string, row: Record<string, Val>): Promise<number> {
  const cols = Object.keys(row);
  const [res] = await conn.query<ResultSetHeader>(
    `INSERT INTO \`${table}\` (${cols.map((c) => `\`${c}\``).join(',')}) VALUES (${cols.map(() => '?').join(',')})`,
    cols.map((c) => row[c]),
  );
  return res.insertId;
}

async function one<T>(conn: Connection, sql: string, params: Val[] = []): Promise<T | null> {
  const [rows] = await conn.query<RowDataPacket[]>(sql, params);
  return (rows[0] as T | undefined) ?? null;
}

type AssigneeType = 'role' | 'user' | 'requester' | 'subject_manager' | 'department_head';

interface StepDef {
  name: string;
  description?: string;
  checklist?: string;
  type: 'task' | 'approval';
  assignee: AssigneeType;
  /** Ma vai tro (role) hoac email nguoi dung (user) */
  value?: string;
  days: number;
  required?: boolean;
}

interface TemplateDef {
  code: string;
  name: string;
  category: 'hr' | 'admin' | 'finance' | 'it' | 'other';
  color?: string;
  description: string;
  steps: StepDef[];
}

const TEMPLATES: TemplateDef[] = [
  {
    code: 'QT_ONBOARD',
    name: 'Tiếp nhận nhân viên mới',
    category: 'hr',
    description: 'Chuẩn bị hồ sơ, tài khoản, thiết bị và hội nhập cho nhân viên mới trong tuần làm việc đầu tiên.',
    steps: [
      {
        name: 'Chuẩn bị hồ sơ và hợp đồng',
        description: 'Thu thập giấy tờ cá nhân, soạn hợp đồng thử việc và tạo hồ sơ nhân viên trên hệ thống.',
        checklist: 'Thu thập CCCD, bằng cấp, sổ BHXH\nSoạn hợp đồng thử việc\nTạo hồ sơ nhân viên trên HRM',
        type: 'task',
        assignee: 'role',
        value: 'hr',
        days: 2,
      },
      {
        name: 'Cấp tài khoản và thiết bị',
        description: 'Tạo email, tài khoản hệ thống và bàn giao thiết bị làm việc.',
        checklist: 'Tạo email công ty\nTạo tài khoản HRM, chat nội bộ\nCấp laptop, màn hình, thẻ ra vào',
        type: 'task',
        assignee: 'user',
        value: 'quanly@hrm.local',
        days: 2,
      },
      {
        name: 'Phân công người hướng dẫn',
        description: 'Quản lý trực tiếp chọn người hướng dẫn và giao việc tuần đầu.',
        type: 'task',
        assignee: 'subject_manager',
        days: 1,
        required: false,
      },
      {
        name: 'Đào tạo hội nhập',
        description: 'Giới thiệu văn hóa, nội quy, chính sách nhân sự và các phòng ban.',
        checklist: 'Nội quy lao động\nChính sách lương, thưởng, phúc lợi\nAn toàn thông tin',
        type: 'task',
        assignee: 'role',
        value: 'hr',
        days: 5,
      },
      {
        name: 'Xác nhận hoàn tất tiếp nhận',
        description: 'Phòng Nhân sự kiểm tra lại toàn bộ các bước và chốt hồ sơ tiếp nhận.',
        type: 'approval',
        assignee: 'role',
        value: 'hr',
        days: 1,
      },
    ],
  },
  {
    code: 'QT_OFFBOARD',
    name: 'Thôi việc và bàn giao',
    category: 'hr',
    description: 'Các bước bắt buộc khi nhân viên nghỉ việc: duyệt, bàn giao, thu hồi tài sản, khóa tài khoản, quyết toán và chốt sổ BHXH.',
    steps: [
      { name: 'Quản lý duyệt nghỉ việc', description: 'Xác nhận ngày làm việc cuối cùng và kế hoạch thay thế.', type: 'approval', assignee: 'subject_manager', days: 2 },
      {
        name: 'Bàn giao công việc',
        description: 'Nhân viên bàn giao công việc, tài liệu đang phụ trách cho người tiếp nhận.',
        checklist: 'Danh sách công việc đang làm\nTài liệu, mật khẩu dùng chung\nĐầu mối khách hàng, đối tác',
        type: 'task',
        assignee: 'subject_manager',
        days: 3,
      },
      { name: 'Thu hồi tài sản', checklist: 'Laptop và phụ kiện\nThẻ nhân viên, thẻ ra vào\nCon dấu, tài liệu gốc (nếu có)', type: 'task', assignee: 'role', value: 'hr', days: 1 },
      { name: 'Khóa tài khoản hệ thống', description: 'Khóa email, tài khoản HRM và các hệ thống nội bộ vào ngày làm việc cuối.', type: 'task', assignee: 'user', value: 'quanly@hrm.local', days: 1 },
      { name: 'Quyết toán lương và chế độ', description: 'Tính lương những ngày làm việc cuối, phép năm chưa dùng và các khoản khấu trừ.', type: 'task', assignee: 'role', value: 'accountant', days: 3 },
      { name: 'Chốt sổ BHXH', description: 'Báo giảm lao động và chốt sổ bảo hiểm xã hội.', type: 'task', assignee: 'role', value: 'hr', days: 5 },
    ],
  },
  {
    code: 'QT_PURCHASE',
    name: 'Đề xuất mua sắm thiết bị',
    category: 'admin',
    description: 'Đề xuất mua thiết bị, công cụ làm việc: duyệt nhu cầu, kiểm tra ngân sách, mua hàng và nhập tài sản.',
    steps: [
      { name: 'Mô tả nhu cầu và báo giá', description: 'Nêu rõ thiết bị cần mua, số lượng, mục đích sử dụng và đính kèm báo giá.', type: 'task', assignee: 'requester', days: 1 },
      { name: 'Trưởng phòng duyệt', type: 'approval', assignee: 'department_head', days: 1 },
      { name: 'Kế toán kiểm tra ngân sách', description: 'Đối chiếu ngân sách phòng ban và phương án thanh toán.', type: 'approval', assignee: 'role', value: 'accountant', days: 2 },
      { name: 'Mua hàng', description: 'Hành chính liên hệ nhà cung cấp, đặt hàng và theo dõi giao nhận.', type: 'task', assignee: 'role', value: 'hr', days: 5 },
      { name: 'Bàn giao và nhập tài sản', checklist: 'Kiểm tra hàng, hóa đơn\nNhập tài sản vào hệ thống\nBàn giao cho người sử dụng', type: 'task', assignee: 'role', value: 'hr', days: 1 },
    ],
  },
  {
    code: 'QT_SALARY_REVIEW',
    name: 'Xét tăng lương định kỳ',
    category: 'hr',
    color: '#8b5cf6',
    description: 'Xét điều chỉnh lương định kỳ theo kết quả đánh giá hiệu suất của nhân viên.',
    steps: [
      { name: 'Lập danh sách đề xuất', description: 'Tổng hợp nhân viên đủ điều kiện xét tăng lương và mức đề xuất theo thang bảng lương.', type: 'task', assignee: 'role', value: 'hr', days: 3 },
      { name: 'Trưởng phòng đánh giá', description: 'Đánh giá kết quả công việc và cho ý kiến về mức tăng đề xuất.', type: 'task', assignee: 'department_head', days: 5 },
      { name: 'Giám đốc phê duyệt', type: 'approval', assignee: 'user', value: 'admin@hrm.local', days: 3 },
      { name: 'Cập nhật lương trên hệ thống', description: 'Tạo quyết định điều chỉnh lương có ngày hiệu lực và cập nhật vào kỳ lương.', type: 'task', assignee: 'role', value: 'accountant', days: 2 },
      { name: 'Thông báo kết quả cho nhân viên', type: 'task', assignee: 'role', value: 'hr', days: 2, required: false },
    ],
  },
];

/** Trang thai tung buoc cua phieu mau: [trang thai, so ngay so voi hom nay khi xong, email nguoi xu ly, ghi chu] */
type StepState = ['done' | 'skipped' | 'rejected', number, string, string | null] | ['in_progress', number] | ['pending'];

interface InstanceDef {
  template: string;
  title: string;
  requester: string;
  subject: string | null;
  start: number;
  note: string | null;
  steps: StepState[];
}

const INSTANCES: InstanceDef[] = [
  {
    template: 'QT_ONBOARD',
    title: 'Tiếp nhận Cao Đình Tuấn - Lập trình viên',
    requester: 'hr@hrm.local',
    subject: 'NV0015',
    start: -4,
    note: 'Nhân viên mới phòng CNTT, làm việc tại văn phòng Hà Nội.',
    steps: [['done', -3, 'hr@hrm.local', 'Đã ký hợp đồng thử việc 2 tháng.'], ['in_progress', -3], ['pending'], ['pending'], ['pending']],
  },
  {
    template: 'QT_ONBOARD',
    title: 'Tiếp nhận Chuyên viên Marketing mới',
    requester: 'hr@hrm.local',
    subject: null,
    start: 0,
    note: 'Ứng viên Nguyễn Thị Hạnh đã nhận thư mời, dự kiến nhận việc vào thứ Hai tuần sau.',
    steps: [['in_progress', 0], ['pending'], ['pending'], ['pending'], ['pending']],
  },
  {
    template: 'QT_PURCHASE',
    title: 'Mua 02 màn hình 27 inch cho nhóm phát triển',
    requester: 'nhanvien@hrm.local',
    subject: 'NV0007',
    start: -3,
    note: 'Màn hình Dell 27 inch 4K, ước tính 12.000.000 đ.',
    steps: [
      ['done', -3, 'nhanvien@hrm.local', 'Đã đính kèm 3 báo giá, chọn nhà cung cấp giá tốt nhất.'],
      ['done', -2, 'quanly@hrm.local', 'Đồng ý, phục vụ dự án mới của phòng.'],
      ['in_progress', -2],
      ['pending'],
      ['pending'],
    ],
  },
  {
    template: 'QT_SALARY_REVIEW',
    title: 'Xét tăng lương định kỳ - Bùi Ngọc Mai',
    requester: 'hr@hrm.local',
    subject: 'NV0008',
    start: -12,
    note: 'Đủ 12 tháng kể từ lần điều chỉnh lương gần nhất.',
    steps: [
      ['done', -10, 'hr@hrm.local', 'Đề xuất tăng 1 bậc theo thang bảng lương.'],
      ['done', -5, 'quanly@hrm.local', 'Hoàn thành tốt KPI cả năm, đề xuất tăng 10%.'],
      ['in_progress', -5],
      ['pending'],
      ['pending'],
    ],
  },
  {
    template: 'QT_OFFBOARD',
    title: 'Thôi việc - Phan Thị Yến',
    requester: 'hr@hrm.local',
    subject: 'NV0017',
    start: -30,
    note: 'Nghỉ việc theo nguyện vọng cá nhân.',
    steps: [
      ['done', -29, 'admin@hrm.local', 'Đồng ý, ngày làm việc cuối theo đơn.'],
      ['done', -26, 'admin@hrm.local', 'Đã bàn giao danh sách khách hàng cho Dương Văn Phúc.'],
      ['done', -24, 'hr@hrm.local', null],
      ['done', -24, 'quanly@hrm.local', 'Đã khóa email và tài khoản HRM.'],
      ['done', -21, 'ketoan@hrm.local', 'Đã thanh toán lương và 3 ngày phép chưa nghỉ.'],
      ['done', -16, 'hr@hrm.local', 'Đã báo giảm BHXH.'],
    ],
  },
  {
    template: 'QT_PURCHASE',
    title: 'Mua ghế công thái học',
    requester: 'nhanvien@hrm.local',
    subject: 'NV0007',
    start: -8,
    note: null,
    steps: [
      ['done', -8, 'nhanvien@hrm.local', 'Ghế công thái học, khoảng 4.500.000 đ.'],
      ['rejected', -7, 'quanly@hrm.local', 'Ngân sách quý này đã hết, đề xuất lại vào quý sau.'],
      ['pending'],
      ['pending'],
      ['pending'],
    ],
  },
];

export default async function seed(conn: Connection): Promise<void> {
  const has = await one<{ n: number }>(conn, 'SELECT COUNT(*) AS n FROM process_templates');
  if (Number(has?.n ?? 0) > 0) return;

  const users = new Map<string, { id: number; employee_id: number | null; role: string }>();
  const [urows] = await conn.query<RowDataPacket[]>('SELECT id, email, employee_id, role FROM users WHERE is_active = 1');
  for (const u of urows) users.set(String(u.email), { id: Number(u.id), employee_id: u.employee_id === null ? null : Number(u.employee_id), role: String(u.role) });
  const admin = users.get('admin@hrm.local');
  if (!admin) return;

  // --- Mau quy trinh ---
  const templateIds = new Map<string, number>();
  for (const t of TEMPLATES) {
    const id = await insert(conn, 'process_templates', {
      code: t.code,
      name: t.name,
      category: t.category,
      description: t.description,
      color: t.color ?? null,
      is_active: 1,
      created_by: admin.id,
      updated_by: admin.id,
    });
    templateIds.set(t.code, id);
    let order = 0;
    for (const s of t.steps) {
      order += 1;
      await insert(conn, 'process_template_steps', {
        template_id: id,
        sort_order: order,
        name: s.name,
        description: s.description ?? null,
        checklist: s.checklist ?? null,
        step_type: s.type,
        assignee_type: s.assignee,
        assignee_role: s.assignee === 'role' ? (s.value ?? null) : null,
        assignee_user_id: s.assignee === 'user' ? (users.get(s.value ?? '')?.id ?? null) : null,
        duration_days: s.days,
        is_required: s.type === 'approval' || s.required !== false ? 1 : 0,
      });
    }
  }

  const userOfEmployee = async (employeeId: number | null | undefined): Promise<number | null> => {
    if (!employeeId) return null;
    const u = await one<{ id: number }>(conn, 'SELECT id FROM users WHERE employee_id = ? AND is_active = 1 ORDER BY id LIMIT 1', [employeeId]);
    return u ? Number(u.id) : null;
  };

  /** Cung quy tac voi process.service (resolveAssignee) */
  const resolve = async (s: StepDef, requester: { id: number; employee_id: number | null }, subjectId: number | null): Promise<number | null> => {
    const base = subjectId ?? requester.employee_id;
    if (s.assignee === 'role') {
      const u = await one<{ id: number }>(conn, 'SELECT id FROM users WHERE role = ? AND is_active = 1 ORDER BY id LIMIT 1', [s.value ?? '']);
      return u ? Number(u.id) : null;
    }
    if (s.assignee === 'user') return users.get(s.value ?? '')?.id ?? null;
    if (s.assignee === 'requester') return requester.id;
    if (!base) return null;
    const e = await one<{ head_id: number | null; manager_id: number | null }>(
      conn,
      'SELECT d.manager_id AS head_id, e.manager_id FROM employees e LEFT JOIN departments d ON d.id = e.department_id WHERE e.id = ?',
      [base],
    );
    if (s.assignee === 'subject_manager') return userOfEmployee(e?.manager_id);
    const head = e?.head_id && Number(e.head_id) !== base ? e.head_id : e?.manager_id;
    return userOfEmployee(head);
  };

  // --- Phieu quy trinh ---
  for (const inst of INSTANCES) {
    const t = TEMPLATES.find((x) => x.code === inst.template);
    const templateId = templateIds.get(inst.template);
    const requester = users.get(inst.requester);
    if (!t || !templateId || !requester) continue;
    const subject = inst.subject ? await one<{ id: number }>(conn, 'SELECT id FROM employees WHERE employee_code = ?', [inst.subject]) : null;
    const subjectId = subject ? Number(subject.id) : null;

    // Han tung buoc = ngay bat dau + tong thoi han luy ke
    let acc = 0;
    const dues = t.steps.map((s) => {
      acc += s.days;
      return day(inst.start + acc);
    });
    const last = inst.steps[inst.steps.length - 1];
    const rejected = inst.steps.find((s) => s[0] === 'rejected');
    const currentIdx = inst.steps.findIndex((s) => s[0] === 'in_progress');
    const status = rejected ? 'rejected' : currentIdx >= 0 ? 'in_progress' : 'completed';
    const endedAt = rejected ? at(rejected[1] as number, '15:30:00') : status === 'completed' && last[0] === 'done' ? at(last[1], '16:00:00') : null;

    const instanceId = await insert(conn, 'process_instances', {
      template_id: templateId,
      template_name: t.name,
      category: t.category,
      color: t.color ?? null,
      title: inst.title,
      subject_employee_id: subjectId,
      requester_id: requester.id,
      note: inst.note,
      status,
      current_step_order: currentIdx >= 0 ? currentIdx + 1 : null,
      started_at: at(inst.start, '08:30:00'),
      due_date: dues[dues.length - 1],
      completed_at: endedAt,
    });

    for (let i = 0; i < t.steps.length; i++) {
      const s = t.steps[i];
      const st = inst.steps[i] ?? ['pending'];
      const assignee = await resolve(s, requester, subjectId);
      const finished = st[0] === 'done' || st[0] === 'skipped' || st[0] === 'rejected';
      const prev = i > 0 ? inst.steps[i - 1] : null;
      const startedDay = i === 0 ? inst.start : prev && prev[0] !== 'pending' ? (prev[1] as number) : null;
      await insert(conn, 'process_instance_steps', {
        instance_id: instanceId,
        sort_order: i + 1,
        name: s.name,
        description: s.description ?? null,
        checklist: s.checklist ?? null,
        step_type: s.type,
        assignee_type: s.assignee,
        assignee_role: s.assignee === 'role' ? (s.value ?? null) : null,
        assignee_user_id: assignee,
        duration_days: s.days,
        is_required: s.type === 'approval' || s.required !== false ? 1 : 0,
        due_date: dues[i],
        status: st[0],
        started_at: st[0] === 'pending' || startedDay === null ? null : at(startedDay, '08:30:00'),
        completed_by: finished ? (users.get(st[2] as string)?.id ?? null) : null,
        completed_at: finished ? at(st[1] as number, '14:00:00') : null,
        note: finished ? ((st[3] as string | null) ?? null) : null,
      });

      // Thong bao cho nguoi phu trach buoc dang xu ly
      if (st[0] === 'in_progress') {
        const recipients =
          s.assignee === 'role'
            ? [...users.values()].filter((u) => u.role === s.value).map((u) => u.id)
            : assignee
              ? [assignee]
              : [admin.id];
        for (const uid of recipients) {
          await insert(conn, 'notifications', {
            user_id: uid,
            title: s.type === 'approval' ? `Quy trình cần bạn phê duyệt: ${s.name}` : `Quy trình cần bạn xử lý: ${s.name}`,
            message: `${inst.title}\nHạn xử lý: ${dues[i].split('-').reverse().join('/')}`,
            link: `/processes/${instanceId}`,
            notification_type: s.type === 'approval' ? 'approval' : 'info',
          });
        }
      }
    }
  }
  console.log(`Quy trinh mau: ${TEMPLATES.length} mau, ${INSTANCES.length} phieu`);
}
