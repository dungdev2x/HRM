/**
 * Du lieu ca nhan cho 5 tai khoan dang nhap nhanh (admin, hr, ketoan, quanly, nhanvien) de trai nghiem
 * day du goc nhin "cua toi": don nghi phep / lam them / thanh toan, viec duoc giao, tai san, nguoi phu thuoc,
 * loi cam on, doi qua, quyet dinh dieu chinh luong, de nghi cap nhat ho so.
 * Them don cho duyet cua nhan vien phong CNTT de hop duyet cua tai khoan quan ly co viec.
 * Chi chay cho tai khoan chua co don nghi phep nao (chay lai an toan).
 */
import type { Connection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';

type Val = string | number | null;

function pad(n: number): string {
  return String(n).padStart(2, '0');
}
function ymd(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
/** Ngay lam viec (thu 2 - thu 6) gan nhat tinh tu hom nay + n ngay, lui ve truoc neu roi vao cuoi tuan */
function workday(n: number): string {
  const d = new Date(Date.now() + n * 86400000);
  while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + (n >= 0 ? 1 : -1));
  return ymd(d);
}
function at(n: number, time = '09:00:00'): string {
  return `${workday(n)} ${time}`;
}

async function insert(conn: Connection, table: string, row: Record<string, Val>): Promise<number> {
  const cols = Object.keys(row);
  const [res] = await conn.query<ResultSetHeader>(
    `INSERT INTO \`${table}\` (${cols.map((c) => `\`${c}\``).join(',')}) VALUES (${cols.map(() => '?').join(',')})`,
    cols.map((c) => row[c]),
  );
  return res.insertId;
}

interface AccountPlan {
  email: string;
  code: string;
  /** Nghi phep da duyet (so ngay truoc, so ngay nghi) va don cho duyet (so ngay sau) */
  leaveApproved: [number, number, string];
  leavePending: [number, number, string] | null;
  overtime: [number, string, string, number, string];
  claims: [string, string, number, number, 'paid' | 'approved' | 'pending'][];
  asset: [string, string, string, number] | null;
  kudosFrom: [string, string, string];
  dependent: [string, 'child' | 'spouse' | 'parent', string] | null;
  task: [string, string, 'todo' | 'in_progress' | 'review' | 'done', 'medium' | 'high' | 'urgent', number, string];
  redemption: [number, 'pending' | 'approved' | 'delivered'] | null;
  salaryChange: [number, number] | null;
  profileRequest: [Record<string, { old: Val; new: Val }>, string] | null;
}

const PLANS: AccountPlan[] = [
  {
    email: 'admin@hrm.local',
    code: 'NV0001',
    leaveApproved: [-45, 2, 'Nghỉ phép năm cùng gia đình'],
    leavePending: null,
    overtime: [-12, '18:00:00', '21:00:00', 3, 'Họp hội đồng quản trị chuẩn bị kế hoạch năm sau'],
    claims: [
      ['TIEPKHACH', 'Tiếp đối tác chiến lược từ Singapore', 4500000, -15, 'paid'],
      ['CONGTAC', 'Vé máy bay dự hội nghị CEO khu vực', 6200000, -4, 'approved'],
    ],
    asset: ['TS-GD01', 'MacBook Pro 14" M3', 'Apple', 52000000],
    kudosFrom: ['NV0002', 'Cảm ơn anh An đã luôn lắng nghe đề xuất cải tiến chính sách phúc lợi của phòng Nhân sự.', 'helpful'],
    dependent: ['Nguyễn Minh Khang', 'child', '2012-08-15'],
    task: ['Phê duyệt kế hoạch ngân sách năm sau', 'Rà soát kế hoạch ngân sách các phòng ban và chốt số liệu trình Hội đồng quản trị.', 'in_progress', 'high', 10, 'NV0001'],
    redemption: null,
    salaryChange: null,
    profileRequest: null,
  },
  {
    email: 'hr@hrm.local',
    code: 'NV0002',
    leaveApproved: [-30, 1, 'Đưa con đi khám sức khỏe'],
    leavePending: [12, 2, 'Về quê dự đám cưới người thân'],
    overtime: [-8, '17:30:00', '20:00:00', 2.5, 'Hoàn thiện hồ sơ tuyển dụng đợt cuối năm'],
    claims: [
      ['DAOTAO', 'Phí tham dự hội thảo Quản trị nhân sự 2026', 2500000, -20, 'paid'],
      ['VPP', 'Mua văn phòng phẩm cho chương trình hội nhập', 850000, -2, 'pending'],
    ],
    asset: ['TS-NS01', 'Laptop ThinkPad T14 Gen 4', 'Lenovo', 28000000],
    kudosFrom: ['NV0005', 'Cảm ơn chị Bích đã hướng dẫn em rất tận tình quy trình đánh giá thử việc.', 'helpful'],
    dependent: ['Lê Bảo Ngọc', 'child', '2016-03-22'],
    task: ['Xây dựng quy chế lương thưởng năm sau', 'Cập nhật thang bảng lương, chính sách thưởng hiệu suất và trình Ban Giám đốc phê duyệt.', 'in_progress', 'high', 14, 'NV0001'],
    redemption: [200, 'delivered'],
    salaryChange: [32000000, 35000000],
    profileRequest: null,
  },
  {
    email: 'ketoan@hrm.local',
    code: 'NV0003',
    leaveApproved: [-20, 1, 'Giải quyết việc gia đình'],
    leavePending: [8, 1, 'Đi làm thủ tục giấy tờ nhà đất'],
    overtime: [-3, '17:30:00', '21:30:00', 4, 'Khóa sổ kế toán và đối chiếu công nợ cuối tháng'],
    claims: [
      ['THIETBI', 'Mua máy tính cầm tay và máy đếm tiền', 3200000, -25, 'paid'],
      ['CONGTAC', 'Công tác phí làm việc với cơ quan thuế', 600000, -1, 'pending'],
    ],
    asset: ['TS-KT01', 'Laptop HP EliteBook 840 G10', 'HP', 26500000],
    kudosFrom: ['NV0006', 'Cảm ơn anh Cường đã cùng em xử lý gấp hồ sơ quyết toán thuế trước hạn.', 'teamwork'],
    dependent: ['Lê Hoàng Phúc', 'child', '2014-11-05'],
    task: ['Quyết toán thuế TNCN năm cho nhân viên', 'Tổng hợp thu nhập, người phụ thuộc và lập tờ khai quyết toán thuế thu nhập cá nhân.', 'todo', 'urgent', 20, 'NV0001'],
    redemption: [350, 'pending'],
    salaryChange: [30000000, 33000000],
    profileRequest: [{ current_address: { old: 'Đống Đa, Hà Nội', new: 'Thanh Xuân, Hà Nội' } }, 'Chuyển nơi ở mới.'],
  },
  {
    email: 'quanly@hrm.local',
    code: 'NV0004',
    leaveApproved: [-60, 3, 'Nghỉ phép năm du lịch cùng gia đình'],
    leavePending: [15, 1, 'Đi khám sức khỏe định kỳ'],
    overtime: [-5, '18:00:00', '22:00:00', 4, 'Giám sát triển khai bản cập nhật hệ thống ngoài giờ'],
    claims: [
      ['THIETBI', 'Mua bộ chuyển đổi và cáp mạng cho phòng họp', 1450000, -18, 'paid'],
      ['TIEPKHACH', 'Tiếp khách hàng dự án chuyển đổi số', 2300000, -3, 'pending'],
    ],
    asset: null,
    kudosFrom: ['NV0007', 'Cảm ơn anh Đức đã review kiến trúc và gỡ rối giúp em sự cố hiệu năng.', 'helpful'],
    dependent: null,
    task: ['Lập kế hoạch nâng cấp hạ tầng CNTT năm sau', 'Đánh giá hiện trạng máy chủ, đề xuất nâng cấp và dự toán chi phí.', 'review', 'high', 6, 'NV0001'],
    redemption: [500, 'approved'],
    salaryChange: [42000000, 45000000],
    profileRequest: null,
  },
];

export default async function seedAccountPersonal(conn: Connection): Promise<void> {
  const [emps] = await conn.query<RowDataPacket[]>('SELECT id, employee_code, full_name, department_id FROM employees');
  const [users] = await conn.query<RowDataPacket[]>('SELECT id, email, employee_id FROM users');
  const emp = (code: string): number => Number(emps.find((e) => e.employee_code === code)?.id ?? 0);
  const userId = (email: string): number | null => Number(users.find((u) => u.email === email)?.id ?? 0) || null;
  const userOfEmp = (empId: number): number | null => Number(users.find((u) => Number(u.employee_id) === empId)?.id ?? 0) || null;
  const [types] = await conn.query<RowDataPacket[]>('SELECT id, code FROM leave_types');
  const leaveType = (code: string): number => Number(types.find((t) => t.code === code)?.id ?? 0);
  const [cats] = await conn.query<RowDataPacket[]>('SELECT id, code FROM expense_categories');
  const cat = (code: string): number => Number(cats.find((c) => c.code === code)?.id ?? 0);
  const [assetCats] = await conn.query<RowDataPacket[]>('SELECT id FROM asset_categories ORDER BY id LIMIT 1');
  const [items] = await conn.query<RowDataPacket[]>('SELECT id, points_cost FROM reward_items');
  const hr = userId('hr@hrm.local');
  const admin = userId('admin@hrm.local');
  const accountant = userId('ketoan@hrm.local');
  const AL = leaveType('AL');
  const year = new Date().getFullYear();
  let claimSeq = 900;

  for (const p of PLANS) {
    const eid = emp(p.code);
    if (!eid) continue;
    const [has] = await conn.query<RowDataPacket[]>('SELECT 1 FROM leave_requests WHERE employee_id = ? LIMIT 1', [eid]);
    if (has.length) continue;
    const [mgrRow] = await conn.query<RowDataPacket[]>('SELECT manager_id FROM employees WHERE id = ?', [eid]);
    const approver = (mgrRow[0]?.manager_id ? userOfEmp(Number(mgrRow[0].manager_id)) : null) ?? admin;

    // Nghi phep: 1 don da duyet (tru quy phep), 1 don cho duyet
    const [aStart, aDays, aReason] = p.leaveApproved;
    await insert(conn, 'leave_requests', {
      employee_id: eid,
      leave_type_id: AL,
      start_date: workday(aStart),
      end_date: workday(aStart + aDays - 1),
      total_days: aDays,
      reason: aReason,
      status: 'approved',
      approver_id: approver,
      approved_at: at(aStart - 3, '10:30:00'),
      created_at: at(aStart - 4, '08:45:00'),
    });
    await conn.query('UPDATE leave_balances SET used_days = used_days + ? WHERE employee_id = ? AND leave_type_id = ? AND year = ?', [aDays, eid, AL, year]);
    // Ngay nghi da duyet: bo ban ghi cham cong tu sinh trung ngay
    await conn.query('DELETE FROM attendance_records WHERE employee_id = ? AND work_date BETWEEN ? AND ?', [eid, workday(aStart), workday(aStart + aDays - 1)]);
    if (p.leavePending) {
      const [s, days, reason] = p.leavePending;
      await insert(conn, 'leave_requests', {
        employee_id: eid,
        leave_type_id: AL,
        start_date: workday(s),
        end_date: workday(s + days - 1),
        total_days: days,
        reason,
        status: 'pending',
      });
    }

    // Lam them gio da duyet
    const [od, st, et, hours, oreason] = p.overtime;
    await insert(conn, 'overtime_requests', {
      employee_id: eid,
      work_date: workday(od),
      start_time: st,
      end_time: et,
      hours,
      overtime_type: 'weekday',
      rate_multiplier: 1.5,
      reason: oreason,
      status: 'approved',
      approver_id: approver,
      approved_at: at(od + 1, '09:15:00'),
    });

    // De nghi thanh toan
    for (const [code, title, amount, d, status] of p.claims) {
      const ym = workday(d).slice(0, 7).replace('-', '');
      await insert(conn, 'expense_claims', {
        claim_no: `EXP-${ym}-${String(++claimSeq).padStart(4, '0')}`,
        employee_id: eid,
        category_id: cat(code),
        title,
        amount,
        expense_date: workday(d),
        description: title,
        status,
        approver_id: status === 'pending' ? null : accountant,
        approved_at: status === 'pending' ? null : at(d + 1, '14:00:00'),
        paid_at: status === 'paid' ? at(d + 3, '10:00:00') : null,
        payment_method: status === 'paid' ? 'bank_transfer' : null,
      });
    }

    // Tai san cap phat
    if (p.asset && assetCats[0]) {
      const [code, name, brand, price] = p.asset;
      const [dup] = await conn.query<RowDataPacket[]>('SELECT id FROM assets WHERE asset_code = ?', [code]);
      const assetId = dup[0]
        ? Number(dup[0].id)
        : await insert(conn, 'assets', {
            asset_code: code,
            name,
            category_id: Number(assetCats[0].id),
            serial_no: `SN-${code}`,
            brand,
            purchase_date: workday(-400),
            purchase_price: price,
            warranty_until: workday(330),
            supplier: 'Công ty TNHH Thiết bị số An Phát',
            department_id: Number(emps.find((e) => Number(e.id) === eid)?.department_id) || null,
            status: 'assigned',
            asset_condition: 'good',
            current_holder_id: eid,
          });
      await insert(conn, 'asset_assignments', {
        asset_id: assetId,
        employee_id: eid,
        assigned_date: workday(-390),
        condition_on_assign: 'new',
        note: 'Cấp phát theo vị trí công việc',
        assigned_by: hr,
      });
    }

    // Loi cam on nhan duoc
    const [kFrom, kMsg, kTag] = p.kudosFrom;
    if (emp(kFrom)) {
      await insert(conn, 'kudos', { from_employee_id: emp(kFrom), to_employee_id: eid, message: kMsg, value_tag: kTag, is_public: 1, created_at: at(-1, '10:20:00') });
    }

    // Nguoi phu thuoc (giam tru gia canh)
    if (p.dependent) {
      const [name, rel, dob] = p.dependent;
      await insert(conn, 'employee_dependents', {
        employee_id: eid,
        full_name: name,
        relationship: rel,
        date_of_birth: dob,
        is_tax_dependent: 1,
        deduction_from: `${year}-01-01`,
      });
    }

    // Viec duoc giao
    const [title, desc, status, priority, due, reporter] = p.task;
    const [tRes] = await conn.query<ResultSetHeader>(
      `INSERT INTO tasks (title, description, status, priority, assignee_id, reporter_id, created_by, start_date, due_date, progress, sort_order, completed_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [title, desc, status, priority, eid, emp(reporter) || eid, userOfEmp(emp(reporter)) ?? admin, workday(-7), workday(due), status === 'review' ? 90 : status === 'in_progress' ? 45 : 0, 50, null, at(-7, '08:30:00')],
    );
    const checklist = ['Thu thập số liệu', 'Lập bản dự thảo', 'Lấy ý kiến các bên liên quan', 'Trình duyệt'];
    for (const [i, c] of checklist.entries()) {
      const done = status === 'review' ? i < 3 : status === 'in_progress' ? i < 2 : false;
      await conn.query('INSERT INTO task_checklist_items (task_id, content, is_done, sort_order) VALUES (?, ?, ?, ?)', [tRes.insertId, c, done ? 1 : 0, i + 1]);
    }

    // Doi qua bang diem thuong
    if (p.redemption) {
      const [cost, rstatus] = p.redemption;
      const item = items.find((i) => Number(i.points_cost) === cost);
      if (item) {
        const rid = await insert(conn, 'reward_redemptions', {
          employee_id: eid,
          reward_item_id: Number(item.id),
          points_cost: cost,
          status: rstatus,
          handled_by: rstatus === 'pending' ? null : hr,
          handled_at: rstatus === 'pending' ? null : at(-2, '15:00:00'),
        });
        await insert(conn, 'points_ledger', {
          employee_id: eid,
          points: -cost,
          reason: 'Đổi quà',
          source_type: 'redemption',
          source_key: `redeem:${rid}`,
          created_by: userOfEmp(eid),
          created_at: at(-3, '11:00:00'),
        });
      }
    }

    // Quyet dinh dieu chinh luong dau nam (da ap dung)
    if (p.salaryChange) {
      const [from, to] = p.salaryChange;
      await insert(conn, 'employee_changes', {
        employee_id: eid,
        change_type: 'salary_adjustment',
        decision_no: `${pad(eid)}/${year}/QĐ-TL`,
        decision_date: `${year}-01-10`,
        effective_date: `${year}-02-01`,
        changes: JSON.stringify({ base_salary: { from, to }, insurance_salary: { from, to } }),
        status: 'applied',
        note: 'Điều chỉnh lương định kỳ theo kết quả đánh giá năm trước',
        created_by: hr,
        applied_at: `${year}-02-01 00:05:00`,
      });
    }

    // De nghi cap nhat ho so
    if (p.profileRequest) {
      const [changes, reason] = p.profileRequest;
      await insert(conn, 'profile_change_requests', { employee_id: eid, changes: JSON.stringify(changes), reason, status: 'pending' });
    }
  }

  // Checklist tiep nhan / nghi viec con viec dang cho de "Viec cua toi" o /onboarding co du lieu
  const [pendingItems] = await conn.query<RowDataPacket[]>(
    "SELECT 1 FROM employee_checklist_items i JOIN employee_checklists c ON c.id = i.checklist_id WHERE c.status = 'in_progress' AND i.status = 'pending' LIMIT 1",
  );
  if (pendingItems.length === 0) {
    // 1) Mo lai cac viec cuoi cua checklist tiep nhan gan nhat (nhan vien thu viec)
    const [lastOnb] = await conn.query<RowDataPacket[]>(
      "SELECT id FROM employee_checklists WHERE checklist_type = 'onboarding' AND status = 'in_progress' ORDER BY reference_date DESC LIMIT 1",
    );
    if (lastOnb[0]) {
      const [items] = await conn.query<RowDataPacket[]>('SELECT id FROM employee_checklist_items WHERE checklist_id = ? ORDER BY sort_order DESC LIMIT 4', [lastOnb[0].id]);
      for (const [i, it] of items.entries()) {
        await conn.query("UPDATE employee_checklist_items SET status = 'pending', done_by = NULL, done_at = NULL, due_date = ? WHERE id = ?", [workday(2 + i * 2), it.id]);
      }
    }
    // 2) Checklist nghi viec cho nhan vien co don nghi viec dang cho duyet
    const [resign] = await conn.query<RowDataPacket[]>(
      "SELECT r.employee_id, r.expected_last_day, e.manager_id FROM resignation_requests r JOIN employees e ON e.id = r.employee_id WHERE r.status IN ('pending','approved') ORDER BY r.id DESC LIMIT 1",
    );
    const [offTpl] = await conn.query<RowDataPacket[]>("SELECT id FROM checklist_templates WHERE checklist_type = 'offboarding' AND is_active = 1 ORDER BY is_default DESC, id LIMIT 1");
    if (resign[0] && offTpl[0]) {
      const r = resign[0];
      const ref = ymd(new Date(r.expected_last_day));
      const [ex] = await conn.query<RowDataPacket[]>("SELECT 1 FROM employee_checklists WHERE employee_id = ? AND checklist_type = 'offboarding' LIMIT 1", [r.employee_id]);
      if (ex.length === 0) {
        const clId = await insert(conn, 'employee_checklists', { employee_id: Number(r.employee_id), template_id: Number(offTpl[0].id), checklist_type: 'offboarding', reference_date: ref, status: 'in_progress', created_by: hr });
        const [tItems] = await conn.query<RowDataPacket[]>('SELECT title, description, assignee_type, due_offset_days, sort_order FROM checklist_template_items WHERE template_id = ? ORDER BY sort_order', [offTpl[0].id]);
        const mgrUser = r.manager_id ? userOfEmp(Number(r.manager_id)) : null;
        const ownUser = userOfEmp(Number(r.employee_id));
        for (const it of tItems) {
          const due = ymd(new Date(new Date(ref).getTime() + Number(it.due_offset_days) * 86400000));
          const assignee = it.assignee_type === 'manager' ? mgrUser : it.assignee_type === 'employee' ? ownUser : null;
          await insert(conn, 'employee_checklist_items', {
            checklist_id: clId, title: String(it.title), description: it.description ?? null, assignee_type: String(it.assignee_type),
            assignee_user_id: assignee, due_date: due, status: 'pending', sort_order: Number(it.sort_order),
          });
        }
      }
    }
  }

  // Don cho duyet cua nhan vien phong CNTT -> hop duyet cua tai khoan quan ly
  const it: [string, 'leave' | 'overtime' | 'adjustment'][] = [
    ['NV0008', 'leave'],
    ['NV0009', 'overtime'],
    ['NV0015', 'adjustment'],
  ];
  for (const [code, kind] of it) {
    const eid = emp(code);
    if (!eid) continue;
    if (kind === 'leave') {
      const [x] = await conn.query<RowDataPacket[]>("SELECT 1 FROM leave_requests WHERE employee_id = ? AND status = 'pending' LIMIT 1", [eid]);
      if (x.length) continue;
      await insert(conn, 'leave_requests', {
        employee_id: eid,
        leave_type_id: AL,
        start_date: workday(5),
        end_date: workday(6),
        total_days: 2,
        reason: 'Về quê thăm bố mẹ',
        status: 'pending',
      });
    } else if (kind === 'overtime') {
      const [x] = await conn.query<RowDataPacket[]>("SELECT 1 FROM overtime_requests WHERE employee_id = ? AND status = 'pending' LIMIT 1", [eid]);
      if (x.length) continue;
      await insert(conn, 'overtime_requests', {
        employee_id: eid,
        work_date: workday(-1),
        start_time: '18:00:00',
        end_time: '21:00:00',
        hours: 3,
        overtime_type: 'weekday',
        rate_multiplier: 1.5,
        reason: 'Xử lý lỗi khẩn cấp trên hệ thống thanh toán',
        status: 'pending',
      });
    } else {
      const [x] = await conn.query<RowDataPacket[]>("SELECT 1 FROM attendance_adjustments WHERE employee_id = ? AND status = 'pending' LIMIT 1", [eid]);
      if (x.length) continue;
      await insert(conn, 'attendance_adjustments', {
        employee_id: eid,
        work_date: workday(-2),
        requested_check_in: at(-2, '08:00:00'),
        requested_check_out: null,
        reason: 'Thẻ chấm công bị lỗi, không ghi nhận giờ vào.',
        status: 'pending',
      });
    }
  }
}
