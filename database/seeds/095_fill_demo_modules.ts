/**
 * Du lieu mau bo sung cho cac module con trong sau khi seed chinh:
 * cham cong 3 thang truoc (de tinh luong), tuyen dung, danh gia hieu suat, dao tao,
 * khen thuong - ky luat, nghi viec, cong tac, giai trinh cong, tam ung, yeu cau cap nhat ho so,
 * uy quyen duyet, tai lieu nhan vien, thong bao noi bo, lich su nhap du lieu.
 *
 * Moi khoi chi chay khi bang tuong ung dang trong, nen chay lai nhieu lan van an toan.
 * Ky luong duoc tinh bang chinh engine tinh luong (scripts rieng), khong chen tay o day.
 */
import type { Connection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';

type Val = string | number | boolean | null;
type Row = Record<string, Val>;

function pad(n: number): string {
  return String(n).padStart(2, '0');
}
function ymd(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
/** Ngay cach hom nay n ngay (am = qua khu) */
function day(n: number): string {
  return ymd(new Date(Date.now() + n * 86400000));
}
function at(n: number, time = '09:00:00'): string {
  return `${day(n)} ${time}`;
}

async function insert(conn: Connection, table: string, row: Row): Promise<number> {
  const cols = Object.keys(row);
  const [res] = await conn.query<ResultSetHeader>(
    `INSERT INTO \`${table}\` (${cols.map((c) => `\`${c}\``).join(',')}) VALUES (${cols.map(() => '?').join(',')})`,
    cols.map((c) => row[c]),
  );
  return res.insertId;
}

async function isEmpty(conn: Connection, table: string): Promise<boolean> {
  const [rows] = await conn.query<RowDataPacket[]>(`SELECT 1 FROM \`${table}\` LIMIT 1`);
  return rows.length === 0;
}

/** Bo sinh so gia ngau nhien co dinh de du lieu on dinh giua cac lan seed */
function rng(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
}

/** Mo ta khoa hoc: dong ket thuc bang ':' la tieu de muc, dong bat dau '- ' la gach dau dong */
const COURSE_DETAILS: Record<string, string> = {
  'DT-001': `Chương trình giúp nhân viên mới nắm được văn hóa, quy định và cách làm việc tại công ty ngay trong tuần đầu tiên.

Mục tiêu:
- Hiểu tầm nhìn, giá trị cốt lõi và sơ đồ tổ chức của công ty
- Nắm được nội quy lao động, chế độ chấm công, nghỉ phép và phúc lợi
- Sử dụng thành thạo hệ thống HRM và các công cụ làm việc chung

Nội dung chính:
- Buổi sáng: giới thiệu công ty, văn hóa doanh nghiệp, gặp gỡ Ban Giám đốc
- Buổi chiều: nội quy, chính sách lương thưởng, an toàn lao động, hướng dẫn sử dụng hệ thống

Đối tượng: toàn bộ nhân viên mới trong 30 ngày đầu làm việc.
Đánh giá: bài trắc nghiệm 20 câu cuối buổi, đạt từ 7/10 điểm.`,
  'DT-002': `Khóa học trực tuyến bắt buộc nhằm giảm rủi ro rò rỉ dữ liệu và tấn công lừa đảo qua email.

Mục tiêu:
- Nhận diện email lừa đảo (phishing) và các thủ đoạn tấn công phi kỹ thuật
- Đặt và quản lý mật khẩu an toàn, bật xác thực hai lớp
- Tuân thủ quy định bảo mật thông tin khách hàng và dữ liệu nhân sự

Nội dung chính:
- Bài 1: Các mối đe dọa an toàn thông tin phổ biến
- Bài 2: Bảo vệ tài khoản và thiết bị làm việc
- Bài 3: Xử lý tình huống khi nghi ngờ bị tấn công
- Bài 4: Quy định bảo mật dữ liệu của công ty

Đối tượng: toàn bộ nhân viên.
Đánh giá: hoàn thành 4 bài học và bài kiểm tra cuối khóa.`,
  'DT-003': `Khóa học thực hành giúp đội ngũ kinh doanh nâng cao tỉ lệ chốt hợp đồng với khách hàng doanh nghiệp.

Mục tiêu:
- Chuẩn bị chiến lược đàm phán dựa trên nhu cầu và quyền lực của các bên
- Xử lý từ chối, phản đối về giá và điều khoản
- Kết thúc thương vụ và duy trì quan hệ sau bán hàng

Nội dung chính:
- Ngày 1: Tâm lý khách hàng B2B, kỹ thuật đặt câu hỏi khai thác nhu cầu
- Ngày 2: Đàm phán giá, nhượng bộ có điều kiện, đóng vai tình huống thực tế

Đối tượng: nhân viên phòng Kinh doanh và Marketing.
Đánh giá: bài thực hành đàm phán theo nhóm, giảng viên chấm điểm.`,
  'DT-004': `Cập nhật các điểm mới của Bộ luật Lao động 2019 và Luật BHXH sửa đổi, áp dụng vào công tác nhân sự, tiền lương.

Mục tiêu:
- Nắm vững quy định về hợp đồng lao động, thời giờ làm việc, nghỉ phép năm
- Tính đúng mức đóng BHXH, BHYT, BHTN và các chế độ ốm đau, thai sản
- Giảm rủi ro tranh chấp lao động khi chấm dứt hợp đồng

Nội dung chính:
- Phần 1: Hợp đồng lao động và kỷ luật lao động
- Phần 2: Tiền lương, làm thêm giờ, nghỉ phép năm (Điều 113, 114)
- Phần 3: Chính sách BHXH mới và hướng dẫn thủ tục

Đối tượng: phòng Hành chính - Nhân sự và Kế toán.
Đánh giá: bài kiểm tra tình huống cuối khóa.`,
  'DT-005': `Khóa học trực tuyến về thiết kế, xây dựng và vận hành hệ thống theo kiến trúc microservices.

Mục tiêu:
- Phân tách hệ thống nguyên khối thành các dịch vụ độc lập
- Thiết kế giao tiếp giữa các dịch vụ qua REST, message queue
- Triển khai, giám sát và mở rộng dịch vụ bằng container

Nội dung chính:
- Tuần 1: Nguyên lý microservices, Domain-Driven Design
- Tuần 2: Giao tiếp đồng bộ và bất đồng bộ, API Gateway
- Tuần 3: Docker, Kubernetes cơ bản, CI/CD
- Tuần 4: Giám sát, log tập trung, xử lý lỗi phân tán

Đối tượng: lập trình viên và kiểm thử phòng Công nghệ thông tin.
Đánh giá: đồ án cuối khóa xây dựng 2 dịch vụ giao tiếp qua hàng đợi.`,
};

export default async function seedFillDemo(conn: Connection): Promise<void> {
  const [emps] = await conn.query<RowDataPacket[]>(
    'SELECT id, employee_code, full_name, department_id, position_id, hire_date, termination_date, status, base_salary FROM employees ORDER BY id',
  );
  const [users] = await conn.query<RowDataPacket[]>('SELECT id, email, employee_id FROM users');
  const emp = (code: string): number => Number(emps.find((e) => e.employee_code === code)?.id ?? 0);
  const user = (email: string): number | null => Number(users.find((u) => u.email === email)?.id ?? 0) || null;
  const admin = user('admin@hrm.local');
  const hr = user('hr@hrm.local');
  const manager = user('quanly@hrm.local');
  const accountant = user('ketoan@hrm.local');
  const [deptRows] = await conn.query<RowDataPacket[]>('SELECT id, code FROM departments');
  const dept = (code: string): number | null => Number(deptRows.find((d) => d.code === code)?.id ?? 0) || null;
  const [posRows] = await conn.query<RowDataPacket[]>('SELECT id, code FROM positions');
  const pos = (code: string): number | null => Number(posRows.find((p) => p.code === code)?.id ?? 0) || null;
  const active = emps.filter((e) => e.status !== 'resigned' && e.status !== 'terminated');

  await seedAttendanceHistory(conn, emps);

  // ---------------- Tuyen dung ----------------
  if (await isEmpty(conn, 'job_postings')) {
    const jobs = [
      { code: 'TD-2026-01', title: 'Lập trình viên Backend (Node.js)', dept: 'IT', pos: 'DEV', qty: 2, min: 20000000, max: 35000000, status: 'open', open: -20, deadline: 25 },
      { code: 'TD-2026-02', title: 'Chuyên viên Tuyển dụng', dept: 'HCNS', pos: 'CVNS', qty: 1, min: 12000000, max: 18000000, status: 'open', open: -12, deadline: 18 },
      { code: 'TD-2026-03', title: 'Nhân viên Kinh doanh B2B', dept: 'KD', pos: 'NVKD', qty: 3, min: 10000000, max: 20000000, status: 'open', open: -8, deadline: 30 },
      { code: 'TD-2026-04', title: 'Kiểm thử phần mềm (QA/QC)', dept: 'IT', pos: 'QA', qty: 1, min: 14000000, max: 22000000, status: 'closed', open: -75, deadline: -30 },
    ];
    const jobIds: Record<string, number> = {};
    for (const j of jobs) {
      jobIds[j.code] = await insert(conn, 'job_postings', {
        code: j.code,
        title: j.title,
        department_id: dept(j.dept),
        position_id: pos(j.pos),
        quantity: j.qty,
        employment_type: 'full_time',
        salary_min: j.min,
        salary_max: j.max,
        location: 'Hà Nội',
        description: `Tham gia đội ngũ ${j.title.toLowerCase()} của công ty, làm việc trong môi trường chuyên nghiệp và có lộ trình thăng tiến rõ ràng.`,
        requirements: 'Tốt nghiệp đại học chuyên ngành liên quan.\nCó tối thiểu 1 năm kinh nghiệm ở vị trí tương đương.\nKỹ năng giao tiếp và làm việc nhóm tốt.',
        benefits: 'Lương tháng 13, thưởng hiệu suất theo quý.\nĐóng BHXH đầy đủ trên lương thực tế.\n12 ngày phép năm, du lịch công ty hằng năm.',
        open_date: day(j.open),
        deadline: day(j.deadline),
        status: j.status,
        created_by: hr,
      });
    }
    const cands: [string, string, string, string, number, number, string, number | null, string][] = [
      // job, ten, email, nguon, kinh nghiem, luong mong muon, giai doan, danh gia, ngay nop (so ngay truoc)
      ['TD-2026-01', 'Nguyễn Đức Mạnh', 'manh.nd@gmail.com', 'linkedin', 3, 28000000, 'interview', 4, '-15'],
      ['TD-2026-01', 'Trần Quang Khải', 'khai.tq@gmail.com', 'job_board', 2, 24000000, 'screening', 3, '-10'],
      ['TD-2026-01', 'Lê Thị Hồng Nhung', 'nhung.lth@gmail.com', 'referral', 4, 32000000, 'offer', 5, '-18'],
      ['TD-2026-01', 'Phạm Văn Long', 'long.pv@gmail.com', 'website', 1, 20000000, 'rejected', 2, '-16'],
      ['TD-2026-02', 'Vũ Thanh Tâm', 'tam.vt@gmail.com', 'facebook', 2, 15000000, 'interview', 4, '-9'],
      ['TD-2026-02', 'Đinh Thu Trang', 'trang.dt@gmail.com', 'website', 1, 13000000, 'applied', null, '-3'],
      ['TD-2026-03', 'Hoàng Minh Tuấn', 'tuan.hm@gmail.com', 'job_board', 2, 14000000, 'screening', 3, '-6'],
      ['TD-2026-03', 'Bùi Thị Ngọc Ánh', 'anh.btn@gmail.com', 'referral', 3, 16000000, 'applied', null, '-2'],
      ['TD-2026-04', 'Ngô Quốc Bảo', 'bao.nq@gmail.com', 'linkedin', 3, 20000000, 'hired', 5, '-60'],
      ['TD-2026-04', 'Lý Thanh Hương', 'huong.lt@gmail.com', 'website', 2, 18000000, 'rejected', 3, '-58'],
    ];
    const r = rng(7);
    const candIds: Record<string, number> = {};
    for (const [job, name, email, source, exp, salary, stage, rating, applied] of cands) {
      candIds[name] = await insert(conn, 'candidates', {
        job_posting_id: jobIds[job],
        full_name: name,
        email,
        phone: `09${Math.floor(10000000 + r() * 89999999)}`,
        date_of_birth: `${1993 + Math.floor(r() * 7)}-${pad(1 + Math.floor(r() * 12))}-${pad(1 + Math.floor(r() * 27))}`,
        gender: /Thị|Thu|Thanh Hương|Ánh|Trang|Tâm/.test(name) ? 'female' : 'male',
        source,
        referrer_employee_id: source === 'referral' ? emp('NV0004') || null : null,
        expected_salary: salary,
        years_of_experience: exp,
        stage,
        rating,
        notes: stage === 'rejected' ? 'Chưa đáp ứng yêu cầu kinh nghiệm thực tế.' : null,
        applied_at: day(Number(applied)),
      });
    }
    const interviews: [string, number, string, number, string, number | null, string | null][] = [
      ['Nguyễn Đức Mạnh', 1, 'online', -8, 'passed', 8, 'Nắm vững Node.js và SQL, trả lời tốt phần thiết kế API.'],
      ['Nguyễn Đức Mạnh', 2, 'onsite', 2, 'pending', null, null],
      ['Lê Thị Hồng Nhung', 1, 'online', -12, 'passed', 9, 'Kinh nghiệm tốt về hệ thống lớn, tư duy kiến trúc rõ ràng.'],
      ['Lê Thị Hồng Nhung', 2, 'onsite', -6, 'passed', 9, 'Phù hợp văn hóa đội, đề xuất đưa offer.'],
      ['Phạm Văn Long', 1, 'phone', -12, 'failed', 4, 'Kiến thức nền chưa vững.'],
      ['Vũ Thanh Tâm', 1, 'onsite', 1, 'pending', null, null],
      ['Ngô Quốc Bảo', 1, 'onsite', -50, 'passed', 8, 'Có kinh nghiệm kiểm thử tự động.'],
    ];
    for (const [name, round, type, d, result, score, feedback] of interviews) {
      await insert(conn, 'interviews', {
        candidate_id: candIds[name],
        round,
        interview_type: type,
        scheduled_at: at(d, round === 1 ? '09:30:00' : '14:00:00'),
        duration_minutes: 60,
        location: type === 'onsite' ? 'Phòng họp tầng 8' : type === 'online' ? 'Google Meet' : 'Điện thoại',
        interviewer_id: emp('NV0004') || null,
        result,
        score,
        feedback,
      });
    }
  }

  // ---------------- Danh gia hieu suat ----------------
  if (await isEmpty(conn, 'review_cycles')) {
    const now = new Date();
    const q = Math.floor(now.getMonth() / 3); // quy hien tai (0-based)
    const qStart = new Date(now.getFullYear(), q * 3, 1);
    const qEnd = new Date(now.getFullYear(), q * 3 + 3, 0);
    const pStart = new Date(now.getFullYear(), q * 3 - 3, 1);
    const pEnd = new Date(now.getFullYear(), q * 3, 0);
    const prev = await insert(conn, 'review_cycles', {
      name: `Đánh giá Quý ${((q + 3) % 4) + 1}/${pStart.getFullYear()}`,
      cycle_type: 'quarterly',
      start_date: ymd(pStart),
      end_date: ymd(pEnd),
      status: 'completed',
      description: 'Đánh giá kết quả công việc theo mục tiêu KPI đã giao đầu quý.',
    });
    const cur = await insert(conn, 'review_cycles', {
      name: `Đánh giá Quý ${q + 1}/${now.getFullYear()}`,
      cycle_type: 'quarterly',
      start_date: ymd(qStart),
      end_date: ymd(qEnd),
      status: 'in_progress',
      description: 'Kỳ đánh giá hiện tại. Nhân viên tự đánh giá trước ngày cuối quý.',
    });
    const goalsByDept: Record<string, [string, string, number][]> = {
      IT: [
        ['Hoàn thành module theo kế hoạch sprint', 'task', 12],
        ['Tỉ lệ lỗi sau phát hành dưới 2%', '%', 2],
        ['Viết tài liệu kỹ thuật cho các API mới', 'tài liệu', 5],
      ],
      KD: [
        ['Doanh số ký mới trong quý', 'VND', 1500000000],
        ['Số khách hàng mới', 'khách hàng', 15],
        ['Tỉ lệ gia hạn hợp đồng', '%', 85],
      ],
      MKT: [
        ['Số khách hàng tiềm năng từ chiến dịch', 'lead', 300],
        ['Tăng lượt truy cập website', '%', 20],
      ],
      HCNS: [
        ['Tuyển đủ nhân sự theo kế hoạch', 'người', 6],
        ['Tổ chức đào tạo hội nhập cho nhân viên mới', 'buổi', 4],
      ],
      KT: [
        ['Đóng sổ kế toán đúng hạn hằng tháng', 'kỳ', 3],
        ['Nộp báo cáo thuế đúng hạn', 'báo cáo', 3],
      ],
      BGD: [['Tăng trưởng doanh thu toàn công ty', '%', 15]],
    };
    const r = rng(11);
    const ratingOf = (s: number): string => (s >= 90 ? 'A' : s >= 80 ? 'B' : s >= 65 ? 'C' : s >= 50 ? 'D' : 'E');
    for (const e of active) {
      const dcode = String(deptRows.find((d) => Number(d.id) === Number(e.department_id))?.code ?? 'BGD');
      const goals = goalsByDept[dcode] ?? goalsByDept.BGD;
      const weight = Math.round((100 / goals.length) * 100) / 100;
      for (const [cycle, done] of [
        [prev, true],
        [cur, false],
      ] as const) {
        for (const [title, unit, target] of goals) {
          const progress = done ? 70 + Math.floor(r() * 31) : 20 + Math.floor(r() * 60);
          await insert(conn, 'performance_goals', {
            review_cycle_id: cycle,
            employee_id: Number(e.id),
            title,
            description: null,
            unit,
            target_value: target,
            actual_value: Math.round((target * progress) / 100),
            weight,
            progress: Math.min(progress, 100),
            status: done ? 'completed' : 'in_progress',
            due_date: done ? ymd(pEnd) : ymd(qEnd),
          });
        }
      }
      const managerId = Number(emps.find((m) => Number(m.department_id) === Number(e.department_id) && Number(m.position_id) && m.id !== e.id)?.id ?? 0);
      const self = 70 + Math.floor(r() * 25);
      const mgr = Math.max(55, Math.min(98, self + Math.floor(r() * 11) - 6));
      const final = Math.round((self * 0.3 + mgr * 0.7) * 100) / 100;
      await insert(conn, 'performance_reviews', {
        review_cycle_id: prev,
        employee_id: Number(e.id),
        reviewer_id: managerId || emp('NV0001') || null,
        self_score: self,
        manager_score: mgr,
        final_score: final,
        rating: ratingOf(final),
        strengths: 'Chủ động trong công việc, hoàn thành đúng hạn các đầu việc được giao.',
        improvements: 'Cần nâng cao kỹ năng trình bày và chia sẻ kiến thức với đồng nghiệp.',
        employee_comment: 'Đồng ý với kết quả đánh giá.',
        manager_comment: final >= 80 ? 'Kết quả tốt, tiếp tục phát huy.' : 'Đạt yêu cầu, cần cải thiện ở các mục tiêu chưa hoàn thành.',
        status: 'completed',
        completed_at: `${ymd(pEnd)} 17:00:00`,
      });
      await insert(conn, 'performance_reviews', {
        review_cycle_id: cur,
        employee_id: Number(e.id),
        reviewer_id: managerId || emp('NV0001') || null,
        self_score: r() > 0.5 ? self : null,
        status: r() > 0.5 ? 'self_assessed' : 'draft',
      });
    }
  }

  // ---------------- Dao tao ----------------
  if (await isEmpty(conn, 'training_courses')) {
    const courses = [
      { code: 'DT-001', title: 'Hội nhập nhân viên mới', type: 'internal', trainer: 'Trần Thị Bích', s: -40, e: -39, h: 8, cost: 0, mand: 1, status: 'completed' },
      { code: 'DT-002', title: 'An toàn thông tin cho nhân viên văn phòng', type: 'online', trainer: 'Phạm Minh Đức', s: -20, e: -6, h: 6, cost: 0, mand: 1, status: 'completed' },
      { code: 'DT-003', title: 'Kỹ năng đàm phán và chốt hợp đồng', type: 'external', trainer: 'Công ty Đào tạo Kỹ năng Việt', s: -3, e: 4, h: 16, cost: 3500000, mand: 0, status: 'ongoing' },
      { code: 'DT-004', title: 'Luật Lao động và chính sách BHXH mới', type: 'external', trainer: 'Luật sư Nguyễn Hữu Thắng', s: 10, e: 11, h: 8, cost: 2000000, mand: 0, status: 'planned' },
      { code: 'DT-005', title: 'Kiến trúc microservices với Node.js', type: 'online', trainer: 'Udemy Business', s: 15, e: 45, h: 24, cost: 1200000, mand: 0, status: 'planned' },
    ];
    const r = rng(23);
    for (const c of courses) {
      const id = await insert(conn, 'training_courses', {
        code: c.code,
        title: c.title,
        description: COURSE_DETAILS[c.code] ?? `Khóa học "${c.title}" nhằm nâng cao năng lực chuyên môn.`,
        course_type: c.type,
        trainer: c.trainer,
        provider: c.type === 'internal' ? 'Phòng Hành chính - Nhân sự' : c.trainer,
        location: c.type === 'online' ? 'Trực tuyến' : 'Phòng đào tạo tầng 9',
        start_date: day(c.s),
        end_date: day(c.e),
        duration_hours: c.h,
        cost_per_person: c.cost,
        capacity: 30,
        is_mandatory: c.mand,
        status: c.status,
      });
      const pool =
        c.code === 'DT-003'
          ? active.filter((e) => [dept('KD'), dept('MKT')].includes(Number(e.department_id)))
          : c.code === 'DT-005'
            ? active.filter((e) => Number(e.department_id) === dept('IT'))
            : c.code === 'DT-004'
              ? active.filter((e) => [dept('HCNS'), dept('KT')].includes(Number(e.department_id)))
              : active;
      for (const e of pool) {
        const done = c.status === 'completed';
        await insert(conn, 'training_enrollments', {
          course_id: id,
          employee_id: Number(e.id),
          status: done ? (r() > 0.08 ? 'completed' : 'failed') : c.status === 'ongoing' ? 'attending' : 'registered',
          score: done ? 6 + Math.round(r() * 40) / 10 : null,
          feedback: done && r() > 0.5 ? 'Nội dung thiết thực, giảng viên nhiệt tình.' : null,
          feedback_rating: done ? 3 + Math.floor(r() * 3) : null,
        });
      }
    }
  }

  // Noi dung chi tiet cho cac khoa hoc mau (cap nhat ca du lieu da seed truoc do voi mo ta mot dong)
  for (const [code, desc] of Object.entries(COURSE_DETAILS)) {
    await conn.query(`UPDATE training_courses SET description = ? WHERE code = ? AND (description IS NULL OR description LIKE 'Khóa học "%')`, [desc, code]);
  }

  // ---------------- Khen thuong - ky luat ----------------
  if (await isEmpty(conn, 'rewards_disciplines')) {
    const items: [string, 'reward' | 'discipline', string, string, string | null, number, number][] = [
      ['NV0007', 'reward', 'Hoàn thành xuất sắc dự án chấm công', 'Bàn giao đúng hạn, không phát sinh lỗi nghiêm trọng.', null, 3000000, -35],
      ['NV0010', 'reward', 'Nhân viên kinh doanh xuất sắc quý', 'Vượt 130% chỉ tiêu doanh số quý.', null, 5000000, -60],
      ['NV0005', 'reward', 'Sáng kiến cải tiến quy trình tuyển dụng', 'Rút ngắn thời gian tuyển dụng trung bình từ 30 xuống 21 ngày.', null, 2000000, -20],
      ['NV0013', 'reward', 'Chiến dịch marketing hiệu quả', 'Chiến dịch tháng 10 đạt 420 khách hàng tiềm năng.', null, 2500000, -12],
      ['NV0011', 'discipline', 'Đi muộn nhiều lần trong tháng', 'Đi muộn 6 lần trong tháng không có lý do chính đáng.', 'reprimand', 0, -25],
      ['NV0015', 'discipline', 'Vi phạm quy định bảo mật thông tin', 'Chia sẻ tài khoản nội bộ cho người ngoài.', 'warning', 500000, -8],
    ];
    let n = 1;
    for (const [code, type, title, reason, level, amount, d] of items) {
      if (!emp(code)) continue;
      await insert(conn, 'rewards_disciplines', {
        employee_id: emp(code),
        record_type: type,
        title,
        reason,
        discipline_level: level,
        amount,
        decision_no: `${pad(n++)}/${new Date().getFullYear()}/QĐ-${type === 'reward' ? 'KT' : 'KL'}`,
        decision_date: day(d),
        include_in_payroll: amount > 0 ? 1 : 0,
        created_by: hr,
      });
    }
  }

  // ---------------- Nghi viec ----------------
  if (await isEmpty(conn, 'resignation_requests')) {
    const resigned = emps.find((e) => e.status === 'resigned');
    if (resigned) {
      const last = resigned.termination_date ? ymd(new Date(resigned.termination_date)) : day(-150);
      const sub = ymd(new Date(new Date(last).getTime() - 30 * 86400000));
      await insert(conn, 'resignation_requests', {
        employee_id: Number(resigned.id),
        submitted_date: sub,
        expected_last_day: last,
        approved_last_day: last,
        reason: 'Chuyển sang môi trường làm việc mới gần nhà hơn.',
        handover_to: emp('NV0011') || null,
        handover_note: 'Đã bàn giao danh sách khách hàng và hồ sơ hợp đồng đang theo dõi.',
        assets_returned: 1,
        final_settlement_done: 1,
        status: 'completed',
        approver_id: hr,
        approved_at: `${sub} 15:00:00`,
      });
    }
    if (emp('NV0012')) {
      await insert(conn, 'resignation_requests', {
        employee_id: emp('NV0012'),
        submitted_date: day(-2),
        expected_last_day: day(28),
        reason: 'Tiếp tục học cao học toàn thời gian.',
        handover_to: emp('NV0010') || null,
        status: 'pending',
      });
    }
  }

  // ---------------- Cong tac ----------------
  if (await isEmpty(conn, 'business_trips')) {
    const trips: [string, string, string, number, number, string, number, number, string][] = [
      ['NV0010', 'TP. Hồ Chí Minh', 'Gặp gỡ và ký hợp đồng với khách hàng khu vực phía Nam', -18, -16, 'plane', 9500000, 5000000, 'completed'],
      ['NV0004', 'Đà Nẵng', 'Triển khai hệ thống cho chi nhánh miền Trung', -6, -4, 'plane', 8000000, 4000000, 'approved'],
      ['NV0011', 'Hải Phòng', 'Khảo sát nhu cầu khách hàng khu công nghiệp', 3, 4, 'company_car', 2500000, 0, 'pending'],
      ['NV0013', 'Quảng Ninh', 'Tổ chức sự kiện giới thiệu sản phẩm', 8, 10, 'car', 6000000, 3000000, 'pending'],
      ['NV0016', 'Nghệ An', 'Hỗ trợ đại lý mở điểm bán', -30, -28, 'train', 3000000, 1500000, 'rejected'],
      ['NV0007', 'TP. Hồ Chí Minh', 'Hỗ trợ triển khai hệ thống chấm công cho chi nhánh phía Nam', 6, 8, 'plane', 9000000, 4000000, 'pending'],
      ['NV0007', 'Bắc Ninh', 'Khảo sát hạ tầng mạng tại nhà máy đối tác', -25, -25, 'company_car', 800000, 0, 'completed'],
    ];
    for (const [code, dest, purpose, s, e, transport, cost, adv, status] of trips) {
      if (!emp(code)) continue;
      await insert(conn, 'business_trips', {
        employee_id: emp(code),
        destination: dest,
        purpose,
        start_date: day(s),
        end_date: day(e),
        total_days: e - s + 1,
        transport,
        estimated_cost: cost,
        advance_amount: adv,
        accommodation: 'Khách sạn theo định mức công ty',
        status,
        approver_id: status === 'pending' ? null : manager,
        approved_at: status === 'pending' ? null : at(s - 3, '10:00:00'),
        reject_reason: status === 'rejected' ? 'Lùi lịch sang tháng sau do trùng kế hoạch kiểm kê.' : null,
      });
    }
  }

  // ---------------- Giai trinh cong ----------------
  if (await isEmpty(conn, 'attendance_adjustments')) {
    const adj: [string, number, string | null, string | null, string, string][] = [
      ['NV0007', -9, '08:02:00', null, 'Quên chấm công ra do họp với khách hàng đến muộn.', 'approved'],
      ['NV0008', -6, '08:00:00', '17:05:00', 'Máy chấm công lỗi, không ghi nhận giờ vào.', 'approved'],
      ['NV0011', -4, '08:00:00', null, 'Đi gặp khách hàng buổi sáng, không qua văn phòng.', 'pending'],
      ['NV0014', -3, null, '17:30:00', 'Quên chấm công ra.', 'pending'],
      ['NV0016', -12, '08:00:00', '17:00:00', 'Làm việc tại kho, không có máy chấm công.', 'rejected'],
    ];
    for (const [code, d, inT, outT, reason, status] of adj) {
      if (!emp(code)) continue;
      await insert(conn, 'attendance_adjustments', {
        employee_id: emp(code),
        work_date: day(d),
        requested_check_in: inT ? at(d, inT) : null,
        requested_check_out: outT ? at(d, outT) : null,
        reason,
        status,
        approver_id: status === 'pending' ? null : manager,
        approved_at: status === 'pending' ? null : at(d + 1, '11:00:00'),
        reject_reason: status === 'rejected' ? 'Không có xác nhận của quản lý kho.' : null,
      });
    }
  }

  // ---------------- Tam ung luong ----------------
  if (await isEmpty(conn, 'salary_advances')) {
    const adv: [string, number, number, string, string][] = [
      ['NV0009', 5000000, -5, 'Chi phí sửa chữa nhà.', 'approved'],
      ['NV0007', 3000000, -1, 'Chi phí sửa xe.', 'pending'],
      ['NV0014', 3000000, -2, 'Đóng học phí cho con.', 'pending'],
      ['NV0016', 4000000, -1, 'Chi phí khám chữa bệnh cho người thân.', 'pending'],
      ['NV0012', 10000000, -10, 'Mua xe máy.', 'rejected'],
    ];
    for (const [code, amount, d, reason, status] of adv) {
      if (!emp(code)) continue;
      await insert(conn, 'salary_advances', {
        employee_id: emp(code),
        amount,
        request_date: day(d),
        reason,
        status,
        approver_id: status === 'pending' ? null : accountant,
        approved_at: status === 'pending' ? null : at(d + 1, '10:00:00'),
        reject_reason: status === 'rejected' ? 'Vượt hạn mức tạm ứng 50% lương tháng.' : null,
      });
    }
  }

  // ---------------- Yeu cau cap nhat ho so ----------------
  if (await isEmpty(conn, 'profile_change_requests')) {
    const reqs: [string, Record<string, { old: Val; new: Val }>, string, string][] = [
      ['NV0007', { phone: { old: '0912345007', new: '0987654321' }, current_address: { old: 'Cầu Giấy, Hà Nội', new: 'Nam Từ Liêm, Hà Nội' } }, 'Đổi số điện thoại và chuyển nhà.', 'pending'],
      ['NV0008', { marital_status: { old: 'single', new: 'married' } }, 'Cập nhật tình trạng hôn nhân.', 'approved'],
      ['NV0013', { bank_account_no: { old: '0011000123456', new: '1903456789012' }, bank_name: { old: 'Vietcombank', new: 'Techcombank' } }, 'Đổi tài khoản nhận lương.', 'pending'],
    ];
    for (const [code, changes, reason, status] of reqs) {
      if (!emp(code)) continue;
      await insert(conn, 'profile_change_requests', {
        employee_id: emp(code),
        changes: JSON.stringify(changes),
        reason,
        status,
        applied_fields: status === 'approved' ? JSON.stringify(Object.keys(changes)) : null,
        reviewer_user_id: status === 'approved' ? hr : null,
        reviewed_at: status === 'approved' ? at(-3, '14:00:00') : null,
      });
    }
  }

  // ---------------- Uy quyen duyet ----------------
  if ((await isEmpty(conn, 'approval_delegations')) && manager && hr) {
    await insert(conn, 'approval_delegations', {
      from_user_id: manager,
      to_user_id: admin ?? hr,
      start_date: day(5),
      end_date: day(9),
      request_types: JSON.stringify(['leave', 'overtime']),
      reason: 'Đi công tác Đà Nẵng, ủy quyền duyệt đơn nghỉ phép và làm thêm giờ.',
      is_active: 1,
      created_by: manager,
    });
    await insert(conn, 'approval_delegations', {
      from_user_id: hr,
      to_user_id: admin ?? hr,
      start_date: day(-20),
      end_date: day(-15),
      request_types: null,
      reason: 'Nghỉ phép năm.',
      is_active: 1,
      created_by: hr,
    });
  }

  // ---------------- Tai lieu nhan vien ----------------
  if (await isEmpty(conn, 'employee_documents')) {
    const types: [string, string, number | null][] = [
      ['cv', 'Sơ yếu lý lịch', null],
      ['degree', 'Bằng tốt nghiệp đại học', null],
      ['id_card', 'Căn cước công dân (bản sao)', 15],
      ['health_check', 'Giấy khám sức khỏe', 1],
    ];
    for (const e of emps.slice(0, 10)) {
      const hire = ymd(new Date(e.hire_date));
      for (const [type, title, years] of types) {
        await insert(conn, 'employee_documents', {
          employee_id: Number(e.id),
          title,
          document_type: type,
          file_url: `/uploads/documents/${String(e.employee_code).toLowerCase()}-${type}.pdf`,
          issued_date: hire,
          expiry_date: years ? `${Number(hire.slice(0, 4)) + years}${hire.slice(4)}` : null,
          uploaded_by: hr,
        });
      }
    }
  }

  // ---------------- Thong bao noi bo ----------------
  const [annCount] = await conn.query<RowDataPacket[]>('SELECT COUNT(*) n FROM announcements');
  if (Number(annCount[0].n) < 3) {
    const anns: [string, string, string, string, number, number][] = [
      ['Lịch nghỉ Tết Dương lịch', 'Toàn thể nhân viên được nghỉ Tết Dương lịch 01/01 theo quy định. Các bộ phận trực vận hành sắp xếp lịch trực và gửi về phòng Nhân sự trước ngày 25/12.', 'holiday', 'high', 1, -1],
      ['Cập nhật chính sách phép năm theo Bộ luật Lao động 2019', 'Từ tháng này, quỹ phép năm được cộng dồn hằng tháng và tăng thêm 1 ngày cho mỗi 5 năm làm việc (Điều 113, 114). Nhân viên xem chi tiết tại mục Quỹ phép.', 'policy', 'normal', 0, -4],
      ['Khám sức khỏe định kỳ năm nay', 'Công ty tổ chức khám sức khỏe định kỳ tại Bệnh viện Hồng Ngọc từ ngày 15 đến 17 tháng tới. Nhân viên đăng ký khung giờ với phòng Hành chính.', 'event', 'normal', 0, -7],
      ['Tiệc tất niên cuối năm', 'Tiệc tất niên dự kiến tổ chức vào tối thứ Sáu tuần cuối tháng 12. Mỗi phòng ban chuẩn bị một tiết mục văn nghệ.', 'event', 'low', 0, -10],
    ];
    for (const [title, content, category, priority, pinned, d] of anns) {
      await insert(conn, 'announcements', {
        title,
        content,
        category,
        priority,
        is_pinned: pinned,
        published_at: at(d, '08:30:00'),
        created_by: hr,
      });
    }
  }

  // ---------------- Phan ca co dinh ----------------
  const [fixedShift] = await conn.query<RowDataPacket[]>('SELECT 1 FROM shift_assignments WHERE is_override = 0 LIMIT 1');
  if (fixedShift.length === 0) {
    const [shifts] = await conn.query<RowDataPacket[]>('SELECT id, code FROM work_shifts');
    const sh = (c: string): number | null => Number(shifts.find((x) => x.code === c)?.id ?? 0) || null;
    const from = `${ymd(new Date(new Date().getFullYear(), new Date().getMonth() - 3, 1))}`;
    const plan: [string, string, string, string][] = [
      ['NV0010', 'CA-S', '1,2,3,4,5,6', 'Kinh doanh trực showroom ca sáng, làm cả thứ Bảy'],
      ['NV0011', 'CA-S', '1,2,3,4,5,6', 'Kinh doanh trực showroom ca sáng, làm cả thứ Bảy'],
      ['NV0012', 'HC', '1,2,3,4,5', 'Ca hành chính'],
      ['NV0016', 'CA-S', '1,2,3,4,5', 'Hỗ trợ kho buổi sáng'],
      ['NV0008', 'HC', '1,2,3,4,5', 'Ca hành chính'],
      ['NV0009', 'HC', '1,2,3,4,5', 'Ca hành chính'],
    ];
    for (const [code, shift, weekdays, note] of plan) {
      if (!emp(code) || !sh(shift)) continue;
      await insert(conn, 'shift_assignments', { employee_id: emp(code), shift_id: sh(shift), effective_from: from, effective_to: null, weekdays, is_override: 0, note });
    }
  }

  // ---------------- Ngay le nam sau ----------------
  const nextYear = new Date().getFullYear() + 1;
  const [nyHol] = await conn.query<RowDataPacket[]>('SELECT 1 FROM holidays WHERE YEAR(holiday_date) = ? LIMIT 1', [nextYear]);
  if (nyHol.length === 0 && nextYear === 2027) {
    const hols: [string, string][] = [
      ['2027-01-01', 'Tết Dương lịch'],
      ['2027-02-05', 'Tết Nguyên đán'],
      ['2027-02-06', 'Tết Nguyên đán'],
      ['2027-02-07', 'Tết Nguyên đán'],
      ['2027-02-08', 'Tết Nguyên đán'],
      ['2027-02-09', 'Tết Nguyên đán'],
      ['2027-04-16', 'Giỗ Tổ Hùng Vương'],
      ['2027-04-30', 'Ngày Giải phóng miền Nam'],
      ['2027-05-01', 'Quốc tế Lao động'],
      ['2027-09-02', 'Quốc khánh'],
      ['2027-09-03', 'Quốc khánh (nghỉ liền kề)'],
    ];
    for (const [d, name] of hols) await conn.query('INSERT IGNORE INTO holidays (holiday_date, name) VALUES (?, ?)', [d, name]);
  }

  // ---------------- Ghi nhan (kudos) trong thang hien tai ----------------
  const monthStart = `${ymd(new Date()).slice(0, 8)}01`;
  const [kThis] = await conn.query<RowDataPacket[]>('SELECT 1 FROM kudos WHERE created_at >= ? LIMIT 1', [monthStart]);
  if (kThis.length === 0) {
    const ks: [string, string, string, string][] = [
      ['NV0002', 'NV0005', 'Cảm ơn Hà đã hoàn thành hồ sơ tuyển dụng đợt cuối năm rất nhanh và chỉn chu!', 'ownership'],
      ['NV0010', 'NV0011', 'Cảm ơn Phúc đã hỗ trợ mình chuẩn bị tài liệu chào giá cho khách hàng lớn.', 'teamwork'],
      ['NV0004', 'NV0008', 'Mai đã phát hiện lỗi bảo mật trước khi phát hành, rất đáng ghi nhận.', 'customer'],
      ['NV0013', 'NV0014', 'Thư đề xuất ý tưởng chiến dịch mới rất sáng tạo, khách hàng phản hồi tích cực.', 'innovation'],
      ['NV0007', 'NV0009', 'Cảm ơn Nam đã ở lại hỗ trợ triển khai hệ thống tối qua.', 'helpful'],
    ];
    const today = new Date().getDate();
    for (const [i, [from, to, message, tag]] of ks.entries()) {
      if (!emp(from) || !emp(to)) continue;
      const back = Math.min(i % today, today - 1);
      await insert(conn, 'kudos', { from_employee_id: emp(from), to_employee_id: emp(to), message, value_tag: tag, is_public: 1, created_at: at(-back, `${pad(9 + i)}:15:00`) });
    }
  }

  // ---------------- Lich su duyet thay (quyet dinh cua nguoi duoc uy quyen) ----------------
  const [delegated] = await conn.query<RowDataPacket[]>('SELECT 1 FROM approval_actions WHERE acted_by_user_id <> approver_user_id LIMIT 1');
  if (delegated.length === 0 && manager && admin) {
    const [lrs] = await conn.query<RowDataPacket[]>(
      "SELECT lr.id, lr.employee_id, lr.created_at FROM leave_requests lr WHERE lr.status = 'approved' AND NOT EXISTS (SELECT 1 FROM approval_requests ar WHERE ar.request_type = 'leave' AND ar.request_id = lr.id) ORDER BY lr.id LIMIT 2",
    );
    const [wf] = await conn.query<RowDataPacket[]>("SELECT id, name FROM approval_workflows WHERE request_type = 'leave' ORDER BY id LIMIT 1");
    for (const lr of lrs) {
      const steps = [{ name: 'Quản lý trực tiếp', node_id: 's1', step_order: 1, approver_type: 'direct_manager', approval_mode: 'any', allow_self_skip: true, escalation_action: 'none' }];
      const reqId = await insert(conn, 'approval_requests', {
        request_type: 'leave',
        request_id: Number(lr.id),
        workflow_id: wf[0] ? Number(wf[0].id) : null,
        workflow_name: wf[0] ? String(wf[0].name) : 'Nghỉ phép',
        steps_snapshot: JSON.stringify(steps),
        current_step: 1,
        total_steps: 1,
        status: 'approved',
        requester_employee_id: Number(lr.employee_id),
        submitted_at: at(-18, '08:40:00'),
        completed_at: at(-17, '10:05:00'),
      });
      await insert(conn, 'approval_actions', {
        approval_request_id: reqId,
        step_order: 1,
        approver_user_id: manager,
        acted_by_user_id: admin,
        action: 'approved',
        comment: 'Duyệt thay theo ủy quyền trong thời gian trưởng phòng đi công tác.',
        acted_at: at(-17, '10:05:00'),
      });
    }
  }

  // ---------------- Bao cao da luu ----------------
  if (await isEmpty(conn, 'saved_reports')) {
    const reps: [string, string, string, string[], Record<string, string>, string, number][] = [
      ['Danh sách nhân viên đang làm việc', 'Mã, họ tên, phòng ban, chức vụ và ngày vào làm của nhân viên chính thức.', 'employees', ['employee_code', 'full_name', 'department_name', 'position_name', 'hire_date', 'status'], { status: 'active' }, 'employee_code', 1],
      ['Đơn nghỉ phép đã duyệt', 'Theo dõi số ngày nghỉ phép đã được duyệt theo nhân viên.', 'leave_requests', ['employee_code', 'employee_name', 'department_name', 'leave_type_name', 'start_date', 'end_date', 'total_days', 'status'], { status: 'approved' }, 'start_date', 1],
      ['Ứng viên đang trong quy trình', 'Danh sách ứng viên theo tin tuyển dụng và giai đoạn.', 'candidates', ['full_name', 'job_title', 'source', 'stage', 'rating', 'expected_salary', 'applied_at'], {}, 'applied_at', 0],
    ];
    for (const [name, description, key, cols, filters, sort, shared] of reps) {
      const columns = cols;
      await insert(conn, 'saved_reports', {
        name,
        description,
        dataset_key: key,
        columns: JSON.stringify(columns),
        filters: JSON.stringify(filters),
        sort_column: sort,
        sort_direction: 'asc',
        is_shared: shared,
        owner_user_id: hr ?? admin,
      });
    }
  }

  // ---------------- Lich su nhap du lieu ----------------
  if (await isEmpty(conn, 'import_jobs')) {
    const jobs: [string, string, string, number, number, number, number][] = [
      ['employees', 'danh-sach-nhan-vien.xlsx', 'completed', 17, 17, 0, -60],
      ['attendance', 'cham-cong-may-thang-truoc.xlsx', 'partial', 352, 348, 4, -30],
      ['employee_allowances', 'phu-cap-nhan-vien.xlsx', 'completed', 27, 27, 0, -28],
      ['attendance', 'cham-cong-loi-dinh-dang.csv', 'failed', 40, 0, 40, -29],
    ];
    for (const [type, file, status, total, ok, err, d] of jobs) {
      await insert(conn, 'import_jobs', {
        import_type: type,
        file_name: file,
        status,
        total_rows: total,
        success_rows: ok,
        error_rows: err,
        errors: err ? JSON.stringify([{ row: 5, messages: ['Mã nhân viên không tồn tại'] }, { row: 12, messages: ['Giờ ra sớm hơn giờ vào'] }].slice(0, Math.min(err, 2))) : null,
        created_by: hr,
        created_at: at(d, '10:15:00'),
      });
    }
  }
}

/**
 * Cham cong 4 thang gan nhat den hom nay (de engine tinh luong va bieu do co so lieu).
 * Bo qua ngay le, thu 7 / CN, ngay truoc khi vao lam hoac sau khi nghi viec, ngay nghi phep da duyet.
 * Ngay da co ban ghi duoc giu nguyen (INSERT IGNORE tren khoa employee_id + work_date).
 * Hom nay: chi co gio vao (chua cham ra).
 */
async function seedAttendanceHistory(conn: Connection, emps: RowDataPacket[]): Promise<void> {
  const now = new Date();
  const from = new Date(now.getFullYear(), now.getMonth() - 4, 1);
  const todayStr = ymd(now);
  const [leaves] = await conn.query<RowDataPacket[]>("SELECT employee_id, start_date, end_date FROM leave_requests WHERE status = 'approved'");
  const onLeave = (empId: number, date: string): boolean =>
    leaves.some((l) => Number(l.employee_id) === empId && ymd(new Date(l.start_date)) <= date && date <= ymd(new Date(l.end_date)));
  const [hol] = await conn.query<RowDataPacket[]>('SELECT holiday_date FROM holidays');
  const holidays = new Set(hol.map((h) => ymd(new Date(h.holiday_date))));
  const [shift] = await conn.query<RowDataPacket[]>('SELECT id FROM work_shifts WHERE is_default = 1 LIMIT 1');
  const shiftId = shift[0] ? Number(shift[0].id) : null;
  const r = rng(97);
  const rows: Val[][] = [];
  for (let d = new Date(from); ymd(d) <= todayStr; d.setDate(d.getDate() + 1)) {
    const wd = d.getDay();
    if (wd === 0 || wd === 6) continue;
    const date = ymd(d);
    const isHoliday = holidays.has(date);
    for (const e of emps) {
      if (new Date(e.hire_date) > d) continue;
      if (e.termination_date && new Date(e.termination_date) <= d) continue;
      // Ngay le: engine tinh luong tu cong theo bang holidays
      if (isHoliday || onLeave(Number(e.id), date)) continue;
      const roll = r();
      if (roll < 0.02) {
        rows.push([e.id, date, shiftId, null, null, 'manual', 0, 0, 0, 0, 'absent']);
        continue;
      }
      const late = roll < 0.12 ? 6 + Math.floor(r() * 35) : 0;
      const inMin = late ? 8 * 60 + late : 7 * 60 + 40 + Math.floor(r() * 20);
      const outMin = 17 * 60 + Math.floor(r() * 45);
      const fmt = (m: number): string => `${date} ${pad(Math.floor(m / 60))}:${pad(m % 60)}:00`;
      const isToday = date === todayStr;
      rows.push([e.id, date, shiftId, fmt(inMin), isToday ? null : fmt(outMin), 'machine', late, 0, isToday ? 0 : 480 - Math.min(late, 60), isToday ? 0 : 1, late ? 'late' : 'present']);
    }
  }
  for (let i = 0; i < rows.length; i += 500) {
    await conn.query(
      `INSERT IGNORE INTO attendance_records
        (employee_id, work_date, shift_id, check_in_at, check_out_at, check_in_method, late_minutes, early_leave_minutes, worked_minutes, work_day_value, status)
       VALUES ?`,
      [rows.slice(i, i + 500)],
    );
  }
}
