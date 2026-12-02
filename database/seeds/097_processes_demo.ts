/**
 * Du lieu mau module Quy trinh (dang so do): 4 mau quy trinh va 6 phieu o cac trang thai khac nhau,
 * phan bo buoc dang xu ly cho cac tai khoan dang nhap nhanh:
 *   - admin (Giam doc): duyet tang luong (dang qua han)
 *   - hr: chuan bi ho so tiep nhan nhan vien moi
 *   - ketoan: kiem tra ngan sach de xuat mua man hinh (phieu da qua 1 vong lam lai)
 *   - quanly (truong phong CNTT): cap tai khoan & thiet bi cho nhan vien moi
 *   - nhanvien: nguoi de xuat mua sam (1 phieu dang chay, 1 phieu bi tu choi tai buoc ke toan)
 *
 * Chay lai an toan: neu 4 mau demo (theo ma QT_ONBOARD / QT_OFFBOARD / QT_PURCHASE / QT_SALARY_REVIEW)
 * da la so do moi thi bo qua; neu la du lieu demo cu (danh sach tuan tu) thi XOA mau demo cu, cac phieu
 * cua chung va thong bao lien ket toi cac phieu do, roi tao lai. Khong dong toi mau / phieu co ma khac.
 */
import type { Connection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { autoLayoutGraph } from '../../src/lib/process-graph/layout';
import { mainPath, stepConfig, stepNodesInOrder, validateProcessGraph } from '../../src/lib/process-graph/graph';
import type { ProcessEdgeBranch, ProcessGraph, ProcessGraphNode } from '../../src/lib/process-graph/types';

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

interface NodeDef {
  id: string;
  type: 'start' | 'task' | 'approval' | 'end';
  name: string;
  description?: string;
  checklist?: string;
  assignee?: AssigneeType;
  /** Ma vai tro (role) hoac email nguoi dung (user) */
  value?: string;
  days?: number;
  required?: boolean;
  outcome?: 'completed' | 'rejected';
}

interface TemplateDef {
  code: string;
  name: string;
  category: 'hr' | 'admin' | 'finance' | 'it' | 'other';
  color?: string;
  description: string;
  nodes: NodeDef[];
  edges: [string, string, ProcessEdgeBranch][];
}

const START: NodeDef = { id: 'start', type: 'start', name: 'Bắt đầu' };
const DONE: NodeDef = { id: 'end', type: 'end', name: 'Hoàn thành', outcome: 'completed' };

const TEMPLATES: TemplateDef[] = [
  {
    code: 'QT_ONBOARD',
    name: 'Tiếp nhận nhân viên mới',
    category: 'hr',
    description: 'Chuẩn bị hồ sơ, tài khoản, thiết bị và hội nhập cho nhân viên mới trong tuần làm việc đầu tiên.',
    nodes: [
      START,
      {
        id: 'docs',
        type: 'task',
        name: 'Chuẩn bị hồ sơ và hợp đồng',
        description: 'Thu thập giấy tờ cá nhân, soạn hợp đồng thử việc và tạo hồ sơ nhân viên trên hệ thống.',
        checklist: 'Thu thập CCCD, bằng cấp, sổ BHXH\nSoạn hợp đồng thử việc\nTạo hồ sơ nhân viên trên HRM',
        assignee: 'role',
        value: 'hr',
        days: 2,
      },
      {
        id: 'accounts',
        type: 'task',
        name: 'Cấp tài khoản và thiết bị',
        description: 'Tạo email, tài khoản hệ thống và bàn giao thiết bị làm việc.',
        checklist: 'Tạo email công ty\nTạo tài khoản HRM, chat nội bộ\nCấp laptop, màn hình, thẻ ra vào',
        assignee: 'user',
        value: 'quanly@hrm.local',
        days: 2,
      },
      { id: 'mentor', type: 'task', name: 'Phân công người hướng dẫn', description: 'Quản lý trực tiếp chọn người hướng dẫn và giao việc tuần đầu.', assignee: 'subject_manager', days: 1, required: false },
      {
        id: 'training',
        type: 'task',
        name: 'Đào tạo hội nhập',
        description: 'Giới thiệu văn hóa, nội quy, chính sách nhân sự và các phòng ban.',
        checklist: 'Nội quy lao động\nChính sách lương, thưởng, phúc lợi\nAn toàn thông tin',
        assignee: 'role',
        value: 'hr',
        days: 5,
      },
      {
        id: 'confirm',
        type: 'approval',
        name: 'Xác nhận hoàn tất tiếp nhận',
        description: 'Phòng Nhân sự kiểm tra lại toàn bộ các bước; chưa đạt thì trả lại bước đào tạo để bổ sung.',
        assignee: 'role',
        value: 'hr',
        days: 1,
      },
      DONE,
    ],
    edges: [
      ['start', 'docs', 'next'],
      ['docs', 'accounts', 'next'],
      ['accounts', 'mentor', 'next'],
      ['mentor', 'training', 'next'],
      ['training', 'confirm', 'next'],
      ['confirm', 'end', 'approved'],
      ['confirm', 'training', 'rejected'],
    ],
  },
  {
    code: 'QT_OFFBOARD',
    name: 'Thôi việc và bàn giao',
    category: 'hr',
    description: 'Các bước bắt buộc khi nhân viên nghỉ việc: duyệt, bàn giao, thu hồi tài sản, khóa tài khoản, quyết toán và chốt sổ BHXH.',
    nodes: [
      START,
      { id: 'approve', type: 'approval', name: 'Quản lý duyệt nghỉ việc', description: 'Xác nhận ngày làm việc cuối cùng và kế hoạch thay thế.', assignee: 'subject_manager', days: 2 },
      {
        id: 'handover',
        type: 'task',
        name: 'Bàn giao công việc',
        description: 'Nhân viên bàn giao công việc, tài liệu đang phụ trách cho người tiếp nhận.',
        checklist: 'Danh sách công việc đang làm\nTài liệu, mật khẩu dùng chung\nĐầu mối khách hàng, đối tác',
        assignee: 'subject_manager',
        days: 3,
      },
      { id: 'assets', type: 'task', name: 'Thu hồi tài sản', checklist: 'Laptop và phụ kiện\nThẻ nhân viên, thẻ ra vào\nCon dấu, tài liệu gốc (nếu có)', assignee: 'role', value: 'hr', days: 1 },
      { id: 'lock', type: 'task', name: 'Khóa tài khoản hệ thống', description: 'Khóa email, tài khoản HRM và các hệ thống nội bộ vào ngày làm việc cuối.', assignee: 'user', value: 'quanly@hrm.local', days: 1 },
      { id: 'settle', type: 'task', name: 'Quyết toán lương và chế độ', description: 'Tính lương những ngày làm việc cuối, phép năm chưa dùng và các khoản khấu trừ.', assignee: 'role', value: 'accountant', days: 3 },
      { id: 'bhxh', type: 'task', name: 'Chốt sổ BHXH', description: 'Báo giảm lao động và chốt sổ bảo hiểm xã hội.', assignee: 'role', value: 'hr', days: 5 },
      DONE,
      { id: 'stay', type: 'end', name: 'Không duyệt nghỉ', outcome: 'rejected' },
    ],
    edges: [
      ['start', 'approve', 'next'],
      ['approve', 'handover', 'approved'],
      ['approve', 'stay', 'rejected'],
      ['handover', 'assets', 'next'],
      ['assets', 'lock', 'next'],
      ['lock', 'settle', 'next'],
      ['settle', 'bhxh', 'next'],
      ['bhxh', 'end', 'next'],
    ],
  },
  {
    code: 'QT_PURCHASE',
    name: 'Đề xuất mua sắm thiết bị',
    category: 'admin',
    description: 'Đề xuất mua thiết bị, công cụ làm việc: duyệt nhu cầu (trả lại để bổ sung nếu chưa đạt), kiểm tra ngân sách, mua hàng và nhập tài sản.',
    nodes: [
      START,
      { id: 'need', type: 'task', name: 'Mô tả nhu cầu và báo giá', description: 'Nêu rõ thiết bị cần mua, số lượng, mục đích sử dụng và đính kèm báo giá.', assignee: 'requester', days: 1 },
      { id: 'head', type: 'approval', name: 'Trưởng phòng duyệt', description: 'Từ chối sẽ trả lại người đề xuất để bổ sung thông tin.', assignee: 'department_head', days: 1 },
      { id: 'budget', type: 'approval', name: 'Kế toán kiểm tra ngân sách', description: 'Đối chiếu ngân sách phòng ban và phương án thanh toán.', assignee: 'role', value: 'accountant', days: 2 },
      { id: 'buy', type: 'task', name: 'Mua hàng', description: 'Hành chính liên hệ nhà cung cấp, đặt hàng và theo dõi giao nhận.', assignee: 'role', value: 'hr', days: 5 },
      { id: 'receive', type: 'task', name: 'Bàn giao và nhập tài sản', checklist: 'Kiểm tra hàng, hóa đơn\nNhập tài sản vào hệ thống\nBàn giao cho người sử dụng', assignee: 'role', value: 'hr', days: 1 },
      DONE,
      { id: 'no_buy', type: 'end', name: 'Không mua', outcome: 'rejected' },
    ],
    edges: [
      ['start', 'need', 'next'],
      ['need', 'head', 'next'],
      ['head', 'budget', 'approved'],
      ['head', 'need', 'rejected'],
      ['budget', 'buy', 'approved'],
      ['budget', 'no_buy', 'rejected'],
      ['buy', 'receive', 'next'],
      ['receive', 'end', 'next'],
    ],
  },
  {
    code: 'QT_SALARY_REVIEW',
    name: 'Xét tăng lương định kỳ',
    category: 'hr',
    color: '#8b5cf6',
    description: 'Xét điều chỉnh lương định kỳ theo kết quả đánh giá hiệu suất; Giám đốc có thể trả lại để lập lại đề xuất.',
    nodes: [
      START,
      { id: 'list', type: 'task', name: 'Lập danh sách đề xuất', description: 'Tổng hợp nhân viên đủ điều kiện xét tăng lương và mức đề xuất theo thang bảng lương.', assignee: 'role', value: 'hr', days: 3 },
      { id: 'review', type: 'task', name: 'Trưởng phòng đánh giá', description: 'Đánh giá kết quả công việc và cho ý kiến về mức tăng đề xuất.', assignee: 'department_head', days: 5 },
      { id: 'director', type: 'approval', name: 'Giám đốc phê duyệt', description: 'Từ chối sẽ trả lại Phòng Nhân sự để lập lại đề xuất.', assignee: 'user', value: 'admin@hrm.local', days: 3 },
      { id: 'apply', type: 'task', name: 'Cập nhật lương trên hệ thống', description: 'Tạo quyết định điều chỉnh lương có ngày hiệu lực và cập nhật vào kỳ lương.', assignee: 'role', value: 'accountant', days: 2 },
      { id: 'inform', type: 'task', name: 'Thông báo kết quả cho nhân viên', assignee: 'role', value: 'hr', days: 2, required: false },
      DONE,
    ],
    edges: [
      ['start', 'list', 'next'],
      ['list', 'review', 'next'],
      ['review', 'director', 'next'],
      ['director', 'apply', 'approved'],
      ['director', 'list', 'rejected'],
      ['apply', 'inform', 'next'],
      ['inform', 'end', 'next'],
    ],
  },
];

/** Lan kich hoat buoc cua phieu mau: [nut, trang thai, ngay xong (so voi hom nay), email nguoi xu ly, ghi chu] hoac [nut, 'in_progress'] */
type Activation = [string, 'done' | 'skipped' | 'rejected', number, string, string | null] | [string, 'in_progress'];

interface InstanceDef {
  template: string;
  title: string;
  requester: string;
  subject: string | null;
  start: number;
  note: string | null;
  history: Activation[];
  /** Nut ket thuc da toi (phieu da ket thuc) */
  end?: string;
}

const INSTANCES: InstanceDef[] = [
  {
    template: 'QT_ONBOARD',
    title: 'Tiếp nhận Cao Đình Tuấn - Lập trình viên',
    requester: 'hr@hrm.local',
    subject: 'NV0015',
    start: -4,
    note: 'Nhân viên mới phòng CNTT, làm việc tại văn phòng Hà Nội.',
    history: [
      ['docs', 'done', -3, 'hr@hrm.local', 'Đã ký hợp đồng thử việc 2 tháng.'],
      ['accounts', 'in_progress'],
    ],
  },
  {
    template: 'QT_ONBOARD',
    title: 'Tiếp nhận Chuyên viên Marketing mới',
    requester: 'hr@hrm.local',
    subject: null,
    start: 0,
    note: 'Ứng viên Nguyễn Thị Hạnh đã nhận thư mời, dự kiến nhận việc vào thứ Hai tuần sau.',
    history: [['docs', 'in_progress']],
  },
  {
    template: 'QT_PURCHASE',
    title: 'Mua 02 màn hình 27 inch cho nhóm phát triển',
    requester: 'nhanvien@hrm.local',
    subject: 'NV0007',
    start: -6,
    note: 'Màn hình Dell 27 inch 4K, ước tính 12.000.000 đ.',
    history: [
      ['need', 'done', -6, 'nhanvien@hrm.local', 'Đính kèm báo giá của 1 nhà cung cấp.'],
      ['head', 'rejected', -5, 'quanly@hrm.local', 'Cần thêm ít nhất 2 báo giá để so sánh trước khi duyệt.'],
      ['need', 'done', -4, 'nhanvien@hrm.local', 'Đã bổ sung 3 báo giá, chọn nhà cung cấp giá tốt nhất.'],
      ['head', 'done', -3, 'quanly@hrm.local', 'Đồng ý, phục vụ dự án mới của phòng.'],
      ['budget', 'in_progress'],
    ],
  },
  {
    template: 'QT_SALARY_REVIEW',
    title: 'Xét tăng lương định kỳ - Bùi Ngọc Mai',
    requester: 'hr@hrm.local',
    subject: 'NV0008',
    start: -12,
    note: 'Đủ 12 tháng kể từ lần điều chỉnh lương gần nhất.',
    history: [
      ['list', 'done', -10, 'hr@hrm.local', 'Đề xuất tăng 1 bậc theo thang bảng lương.'],
      ['review', 'done', -5, 'quanly@hrm.local', 'Hoàn thành tốt KPI cả năm, đề xuất tăng 10%.'],
      ['director', 'in_progress'],
    ],
  },
  {
    template: 'QT_OFFBOARD',
    title: 'Thôi việc - Phan Thị Yến',
    requester: 'hr@hrm.local',
    subject: 'NV0017',
    start: -30,
    note: 'Nghỉ việc theo nguyện vọng cá nhân.',
    history: [
      ['approve', 'done', -29, 'admin@hrm.local', 'Đồng ý, ngày làm việc cuối theo đơn.'],
      ['handover', 'done', -26, 'admin@hrm.local', 'Đã bàn giao danh sách khách hàng cho Dương Văn Phúc.'],
      ['assets', 'done', -24, 'hr@hrm.local', null],
      ['lock', 'done', -24, 'quanly@hrm.local', 'Đã khóa email và tài khoản HRM.'],
      ['settle', 'done', -21, 'ketoan@hrm.local', 'Đã thanh toán lương và 3 ngày phép chưa nghỉ.'],
      ['bhxh', 'done', -16, 'hr@hrm.local', 'Đã báo giảm BHXH.'],
    ],
    end: 'end',
  },
  {
    template: 'QT_PURCHASE',
    title: 'Mua ghế công thái học',
    requester: 'nhanvien@hrm.local',
    subject: 'NV0007',
    start: -9,
    note: null,
    history: [
      ['need', 'done', -9, 'nhanvien@hrm.local', 'Ghế công thái học, khoảng 4.500.000 đ.'],
      ['head', 'done', -8, 'quanly@hrm.local', 'Đồng ý về nhu cầu.'],
      ['budget', 'rejected', -7, 'ketoan@hrm.local', 'Ngân sách quý này đã hết, đề xuất lại vào quý sau.'],
    ],
    end: 'no_buy',
  },
];

const DEMO_CODES = TEMPLATES.map((t) => t.code);

/** Dung so do tu dinh nghia mau, sap xep tu dong va kiem tra hop le */
function buildGraph(t: TemplateDef, users: Map<string, { id: number }>): ProcessGraph {
  const nodes: ProcessGraphNode[] = t.nodes.map((n) => ({
    id: n.id,
    type: n.type,
    x: 0,
    y: 0,
    data:
      n.type === 'task' || n.type === 'approval'
        ? {
            name: n.name,
            description: n.description ?? null,
            checklist: n.checklist ?? null,
            assignee_type: n.assignee ?? 'role',
            assignee_role: n.assignee === 'role' ? (n.value ?? null) : null,
            assignee_user_id: n.assignee === 'user' ? (users.get(n.value ?? '')?.id ?? null) : null,
            duration_days: n.days ?? 1,
            is_required: n.type === 'approval' || n.required !== false,
          }
        : n.type === 'end'
          ? { name: n.name, outcome: n.outcome ?? 'completed' }
          : { name: n.name },
  }));
  const edges = t.edges.map(([source, target, branch]) => ({ id: `e_${source}_${branch}`, source, target, branch }));
  const graph = autoLayoutGraph({ version: 1, nodes, edges });
  const issues = validateProcessGraph(graph);
  if (issues.length) throw new Error(`So do mau ${t.code} khong hop le: ${issues.map((i) => i.message).join('; ')}`);
  return graph;
}

/** Du lieu demo da la so do moi chua (khong con nut 's1' cua ban chuyen doi tu danh sach cu) */
async function demoUpToDate(conn: Connection): Promise<boolean> {
  const [rows] = await conn.query<RowDataPacket[]>(`SELECT code, graph FROM process_templates WHERE code IN (${DEMO_CODES.map(() => '?').join(',')})`, DEMO_CODES);
  if (rows.length !== DEMO_CODES.length) return false;
  return rows.every((r) => {
    const g = typeof r.graph === 'string' ? JSON.parse(r.graph) : r.graph;
    return !!g && Array.isArray(g.nodes) && !g.nodes.some((n: { id: string }) => /^s\d+$/.test(n.id));
  });
}

/** Xoa mau demo cu + phieu cua chung + thong bao lien ket toi cac phieu do */
async function removeOldDemo(conn: Connection): Promise<void> {
  const [tpl] = await conn.query<RowDataPacket[]>(`SELECT id FROM process_templates WHERE code IN (${DEMO_CODES.map(() => '?').join(',')})`, DEMO_CODES);
  const templateIds = tpl.map((r) => Number(r.id));
  if (templateIds.length === 0) return;
  const [inst] = await conn.query<RowDataPacket[]>(`SELECT id FROM process_instances WHERE template_id IN (${templateIds.map(() => '?').join(',')})`, templateIds);
  const instanceIds = inst.map((r) => Number(r.id));
  if (instanceIds.length) {
    const links = instanceIds.map((id) => `/processes/${id}`);
    await conn.query(`DELETE FROM notifications WHERE link IN (${links.map(() => '?').join(',')})`, links);
    await conn.query(`DELETE FROM process_instance_steps WHERE instance_id IN (${instanceIds.map(() => '?').join(',')})`, instanceIds);
    await conn.query(`DELETE FROM process_instances WHERE id IN (${instanceIds.map(() => '?').join(',')})`, instanceIds);
  }
  await conn.query(`DELETE FROM process_template_steps WHERE template_id IN (${templateIds.map(() => '?').join(',')})`, templateIds);
  await conn.query(`DELETE FROM process_templates WHERE id IN (${templateIds.map(() => '?').join(',')})`, templateIds);
  console.log(`Quy trinh mau: da xoa du lieu demo cu (${templateIds.length} mau, ${instanceIds.length} phieu)`);
}

export default async function seed(conn: Connection): Promise<void> {
  if (await demoUpToDate(conn)) return;

  const users = new Map<string, { id: number; employee_id: number | null; role: string }>();
  const [urows] = await conn.query<RowDataPacket[]>('SELECT id, email, employee_id, role FROM users WHERE is_active = 1');
  for (const u of urows) users.set(String(u.email), { id: Number(u.id), employee_id: u.employee_id === null ? null : Number(u.employee_id), role: String(u.role) });
  const admin = users.get('admin@hrm.local');
  if (!admin) return;

  await removeOldDemo(conn);

  // --- Mau quy trinh ---
  const graphs = new Map<string, { id: number; graph: ProcessGraph }>();
  for (const t of TEMPLATES) {
    const graph = buildGraph(t, users);
    const id = await insert(conn, 'process_templates', {
      code: t.code,
      name: t.name,
      category: t.category,
      description: t.description,
      color: t.color ?? null,
      is_active: 1,
      graph: JSON.stringify(graph),
      created_by: admin.id,
      updated_by: admin.id,
    });
    graphs.set(t.code, { id, graph });
    let order = 0;
    for (const n of stepNodesInOrder(graph)) {
      const c = stepConfig(n);
      order += 1;
      await insert(conn, 'process_template_steps', {
        template_id: id,
        node_id: n.id,
        sort_order: order,
        name: n.data.name,
        description: c.description,
        checklist: c.checklist,
        step_type: n.type,
        assignee_type: c.assignee_type,
        assignee_role: c.assignee_role,
        assignee_user_id: c.assignee_user_id,
        duration_days: c.duration_days,
        is_required: c.is_required ? 1 : 0,
      });
    }
  }

  const userOfEmployee = async (employeeId: number | null | undefined): Promise<number | null> => {
    if (!employeeId) return null;
    const u = await one<{ id: number }>(conn, 'SELECT id FROM users WHERE employee_id = ? AND is_active = 1 ORDER BY id LIMIT 1', [employeeId]);
    return u ? Number(u.id) : null;
  };

  /** Cung quy tac voi process.service (resolveAssignee) */
  const resolve = async (n: ProcessGraphNode, requester: { id: number; employee_id: number | null }, subjectId: number | null): Promise<number | null> => {
    const c = stepConfig(n);
    const base = subjectId ?? requester.employee_id;
    if (c.assignee_type === 'role') {
      const u = await one<{ id: number }>(conn, 'SELECT id FROM users WHERE role = ? AND is_active = 1 ORDER BY id LIMIT 1', [c.assignee_role ?? '']);
      return u ? Number(u.id) : null;
    }
    if (c.assignee_type === 'user') return c.assignee_user_id;
    if (c.assignee_type === 'requester') return requester.id;
    if (!base) return null;
    const e = await one<{ head_id: number | null; manager_id: number | null }>(
      conn,
      'SELECT d.manager_id AS head_id, e.manager_id FROM employees e LEFT JOIN departments d ON d.id = e.department_id WHERE e.id = ?',
      [base],
    );
    if (c.assignee_type === 'subject_manager') return userOfEmployee(e?.manager_id);
    const head = e?.head_id && Number(e.head_id) !== base ? e.head_id : e?.manager_id;
    return userOfEmployee(head);
  };

  // --- Phieu quy trinh ---
  for (const inst of INSTANCES) {
    const t = TEMPLATES.find((x) => x.code === inst.template);
    const tpl = graphs.get(inst.template);
    const requester = users.get(inst.requester);
    if (!t || !tpl || !requester) continue;
    const graph = tpl.graph;
    const subject = inst.subject ? await one<{ id: number }>(conn, 'SELECT id FROM employees WHERE employee_code = ?', [inst.subject]) : null;
    const subjectId = subject ? Number(subject.id) : null;

    const main = mainPath(graph);
    const endNode = inst.end ? graph.nodes.find((n) => n.id === inst.end) : undefined;
    const currentIdx = inst.history.findIndex((h) => h[1] === 'in_progress');
    const status = currentIdx >= 0 ? 'in_progress' : endNode?.data.outcome === 'rejected' ? 'rejected' : 'completed';
    const last = inst.history[inst.history.length - 1];
    const endedAt = status !== 'in_progress' && last[1] !== 'in_progress' ? at(last[2], '16:00:00') : null;

    const instanceId = await insert(conn, 'process_instances', {
      template_id: tpl.id,
      template_name: t.name,
      category: t.category,
      color: t.color ?? null,
      title: inst.title,
      subject_employee_id: subjectId,
      requester_id: requester.id,
      note: inst.note,
      status,
      current_step_order: currentIdx >= 0 ? currentIdx + 1 : null,
      graph_snapshot: JSON.stringify(graph),
      planned_steps: main.length,
      end_node_id: endNode ? endNode.id : null,
      started_at: at(inst.start, '08:30:00'),
      due_date: day(inst.start + main.reduce((s, n) => s + stepConfig(n).duration_days, 0)),
      completed_at: endedAt,
    });

    for (let i = 0; i < inst.history.length; i++) {
      const h = inst.history[i];
      const n = graph.nodes.find((x) => x.id === h[0]);
      if (!n) throw new Error(`Phieu mau "${inst.title}": khong co nut ${h[0]}`);
      const c = stepConfig(n);
      const prev = i > 0 ? inst.history[i - 1] : null;
      const startedDay = prev && prev[1] !== 'in_progress' ? prev[2] : inst.start;
      const assignee = await resolve(n, requester, subjectId);
      const finished = h[1] !== 'in_progress';
      const due = day(startedDay + c.duration_days);
      await insert(conn, 'process_instance_steps', {
        instance_id: instanceId,
        node_id: n.id,
        sort_order: i + 1,
        name: n.data.name,
        description: c.description,
        checklist: c.checklist,
        step_type: n.type,
        assignee_type: c.assignee_type,
        assignee_role: c.assignee_role,
        assignee_user_id: assignee,
        duration_days: c.duration_days,
        is_required: c.is_required ? 1 : 0,
        due_date: due,
        status: h[1],
        started_at: at(startedDay, i === 0 ? '08:30:00' : '14:05:00'),
        completed_by: finished ? (users.get(h[3])?.id ?? null) : null,
        completed_at: finished ? at(h[2], '14:00:00') : null,
        note: finished ? h[4] : null,
      });

      // Thong bao cho nguoi phu trach buoc dang xu ly
      if (!finished) {
        const recipients =
          c.assignee_type === 'role'
            ? [...users.values()].filter((u) => u.role === c.assignee_role).map((u) => u.id)
            : assignee
              ? [assignee]
              : [admin.id];
        for (const uid of recipients) {
          await insert(conn, 'notifications', {
            user_id: uid,
            title: n.type === 'approval' ? `Quy trình cần bạn phê duyệt: ${n.data.name}` : `Quy trình cần bạn xử lý: ${n.data.name}`,
            message: `${inst.title}\nHạn xử lý: ${due.split('-').reverse().join('/')}`,
            link: `/processes/${instanceId}`,
            notification_type: n.type === 'approval' ? 'approval' : 'info',
          });
        }
      }
    }
  }
  console.log(`Quy trinh mau: ${TEMPLATES.length} mau (so do), ${INSTANCES.length} phieu`);
}
