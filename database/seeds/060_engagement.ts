/**
 * Du lieu mau: gan ket nhan vien (ghi nhan, khao sat eNPS, gop y an danh) - fork P6.
 */
import type { Connection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';

async function idsByCode(conn: Connection): Promise<Map<string, { id: number; department_id: number | null }>> {
  const [rows] = await conn.query<RowDataPacket[]>('SELECT id, employee_code, department_id FROM employees');
  return new Map(rows.map((r) => [String(r.employee_code), { id: Number(r.id), department_id: r.department_id === null ? null : Number(r.department_id) }]));
}

function daysAgo(n: number, time = '09:30:00'): string {
  const d = new Date(Date.now() - n * 86400000);
  return `${d.toISOString().slice(0, 10)} ${time}`;
}

export default async function seedEngagement(conn: Connection): Promise<void> {
  const emp = await idsByCode(conn);
  const id = (code: string): number => emp.get(code)?.id ?? 0;
  const [hrRows] = await conn.query<RowDataPacket[]>("SELECT id FROM users WHERE email = 'hr@hrm.local'");
  const hrUserId = Number(hrRows[0]?.id ?? 0) || null;

  // 1. Ghi nhan (kudos)
  const kudos: [string, string, string, string, number][] = [
    ['NV0004', 'NV0007', 'ownership', 'Cảm ơn Huy đã chủ động xử lý sự cố máy chủ lúc nửa đêm, hệ thống chạy lại chỉ sau 20 phút!', 2],
    ['NV0007', 'NV0008', 'helpful', 'Cảm ơn Mai đã review code rất kỹ và hướng dẫn mình phần kiểm thử tự động.', 5],
    ['NV0010', 'NV0011', 'customer', 'Phúc đã chăm sóc khách hàng ABC cực kỳ tận tâm, khách vừa ký gia hạn hợp đồng 2 năm.', 7],
    ['NV0002', 'NV0005', 'teamwork', 'Hà đã hỗ trợ cả phòng hoàn thành hồ sơ BHXH đúng hạn. Cảm ơn em!', 9],
    ['NV0013', 'NV0014', 'innovation', 'Ý tưởng chiến dịch video ngắn của Thư giúp lượt tiếp cận tăng gấp đôi.', 12],
    ['NV0008', 'NV0009', 'helpful', 'Cảm ơn Nam đã phát hiện lỗi quan trọng trước khi phát hành.', 15],
  ];
  const kudosIds: number[] = [];
  for (const [from, to, tag, message, ago] of kudos) {
    const [res] = await conn.query<ResultSetHeader>(
      'INSERT INTO kudos (from_employee_id, to_employee_id, message, value_tag, is_public, created_at) VALUES (?, ?, ?, ?, 1, ?)',
      [id(from), id(to), message, tag, daysAgo(ago)],
    );
    kudosIds.push(res.insertId);
  }
  const [userRows] = await conn.query<RowDataPacket[]>('SELECT id FROM users ORDER BY id');
  for (const [i, kid] of kudosIds.entries()) {
    for (const [j, u] of userRows.slice(0, 2 + (i % 3)).entries()) {
      await conn.query('INSERT IGNORE INTO kudos_reactions (kudos_id, user_id, emoji) VALUES (?, ?, ?)', [kid, Number(u.id), ['👏', '❤️', '🎉'][(i + j) % 3]]);
    }
  }

  // 2. Khao sat eNPS da dong voi 12 phan hoi an danh
  const [enps] = await conn.query<ResultSetHeader>(
    `INSERT INTO surveys (title, description, survey_type, is_anonymous, start_date, end_date, status, created_by)
     VALUES (?, ?, 'enps', 1, ?, ?, 'closed', ?)`,
    [
      'Khảo sát mức độ gắn kết quý III',
      'Khảo sát ẩn danh định kỳ giúp công ty hiểu mức độ hài lòng và gắn bó của nhân viên.',
      daysAgo(70).slice(0, 10),
      daysAgo(55).slice(0, 10),
      hrUserId,
    ],
  );
  const enpsId = enps.insertId;
  const questions: [string, string, number][] = [
    ['enps', 'Mức độ sẵn sàng giới thiệu công ty là nơi làm việc tốt cho bạn bè, người thân (0–10)?', 1],
    ['rating_5', 'Bạn hài lòng với môi trường làm việc ở mức nào?', 1],
    ['text', 'Công ty nên thay đổi điều gì để bạn gắn bó hơn?', 0],
  ];
  const qIds: number[] = [];
  for (const [i, [type, text, required]] of questions.entries()) {
    const [q] = await conn.query<ResultSetHeader>(
      'INSERT INTO survey_questions (survey_id, question_type, text, required, sort_order) VALUES (?, ?, ?, ?, ?)',
      [enpsId, type, text, required, i],
    );
    qIds.push(q.insertId);
  }
  // 5 phan hoi tu CNTT (du nguong an danh de hien theo phong ban), con lai rai rac
  const respondents = ['NV0004', 'NV0007', 'NV0008', 'NV0009', 'NV0015', 'NV0002', 'NV0005', 'NV0003', 'NV0006', 'NV0010', 'NV0011', 'NV0013'];
  const scores = [9, 10, 8, 9, 7, 10, 6, 9, 8, 5, 9, 10];
  const ratings = [5, 5, 4, 4, 4, 5, 3, 4, 4, 2, 4, 5];
  const comments = [
    'Muốn có thêm chương trình đào tạo kỹ năng chuyên sâu.',
    null,
    'Nên có chính sách làm việc linh hoạt 1–2 ngày/tuần.',
    null,
    'Cần cải thiện quy trình phê duyệt chi phí, hiện còn chậm.',
    'Môi trường rất tốt, mong duy trì các hoạt động team building.',
    'Khối lượng công việc cuối quý quá tải.',
    null,
    null,
    'Chế độ lương thưởng chưa cạnh tranh so với thị trường.',
    null,
    'Nên tổ chức thêm các buổi chia sẻ kiến thức nội bộ.',
  ];
  for (const [i, code] of respondents.entries()) {
    const [r] = await conn.query<ResultSetHeader>(
      'INSERT INTO survey_responses (survey_id, respondent_user_id, department_id, submitted_at) VALUES (?, NULL, ?, ?)',
      [enpsId, emp.get(code)?.department_id ?? null, daysAgo(68 - i)],
    );
    await conn.query('INSERT INTO survey_answers (response_id, question_id, value_number) VALUES (?, ?, ?), (?, ?, ?)', [
      r.insertId,
      qIds[0],
      scores[i],
      r.insertId,
      qIds[1],
      ratings[i],
    ]);
    if (comments[i]) {
      await conn.query('INSERT INTO survey_answers (response_id, question_id, value_text) VALUES (?, ?, ?)', [r.insertId, qIds[2], comments[i]]);
    }
  }
  // Ghi nhan tham gia cho cac tai khoan co that (khong lien ket voi cau tra loi)
  for (const u of userRows) {
    await conn.query('INSERT IGNORE INTO survey_participation (survey_id, user_id, responded_at) VALUES (?, ?, ?)', [enpsId, Number(u.id), daysAgo(66)]);
  }

  // 3. Khao sat nhanh dang mo (chua co phan hoi)
  const [pulse] = await conn.query<ResultSetHeader>(
    `INSERT INTO surveys (title, description, survey_type, is_anonymous, start_date, end_date, status, created_by)
     VALUES (?, ?, 'pulse', 1, ?, ?, 'open', ?)`,
    [
      'Khảo sát nhanh tháng này',
      'Chỉ mất 1 phút. Câu trả lời hoàn toàn ẩn danh.',
      daysAgo(3).slice(0, 10),
      new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
      hrUserId,
    ],
  );
  const pulseQuestions: [string, string, string | null][] = [
    ['rating_5', 'Bạn hài lòng với công việc hiện tại ở mức nào?', null],
    ['single_choice', 'Khối lượng công việc gần đây của bạn', JSON.stringify(['Quá ít', 'Vừa phải', 'Hơi nhiều', 'Quá tải'])],
    ['multi_choice', 'Bạn muốn công ty tổ chức hoạt động nào?', JSON.stringify(['Du lịch', 'Thể thao', 'Đào tạo kỹ năng', 'Tiệc cuối năm'])],
    ['text', 'Góp ý thêm (nếu có)', null],
  ];
  for (const [i, [type, text, options]] of pulseQuestions.entries()) {
    await conn.query('INSERT INTO survey_questions (survey_id, question_type, text, options, required, sort_order) VALUES (?, ?, ?, ?, ?, ?)', [
      pulse.insertId,
      type,
      text,
      options,
      type === 'text' ? 0 : 1,
      i,
    ]);
  }

  // 4. Gop y an danh
  const [deptRows] = await conn.query<RowDataPacket[]>("SELECT id FROM departments WHERE code = 'IT'");
  const itDept = Number(deptRows[0]?.id ?? 0) || null;
  const feedback: [string, string, number | null, string, string | null, number, string][] = [
    ['suggestion', 'Đề xuất lắp thêm máy lọc nước ở tầng 8, hiện chỉ có một máy cho cả tầng.', itDept, 'resolved', 'Cảm ơn góp ý của bạn. Công ty đã đặt mua thêm 1 máy lọc nước, dự kiến lắp đặt trong tuần sau.', 20, 'DEMOAB12CD34'],
    ['question', 'Chính sách làm việc từ xa của công ty áp dụng cho những vị trí nào?', null, 'in_review', null, 6, 'DEMOEF56GH78'],
    ['complaint', 'Điều hòa phòng họp lớn thường xuyên không hoạt động, ảnh hưởng tới các buổi họp với khách hàng.', null, 'new', null, 1, 'DEMOJK9LMN2P'],
  ];
  for (const [category, content, dept, status, reply, ago, code] of feedback) {
    await conn.query(
      `INSERT INTO anonymous_feedback (category, content, department_id, status, hr_reply, replied_at, tracking_code, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [category, content, dept, status, reply, reply ? daysAgo(ago - 2) : null, code, daysAgo(ago)],
    );
  }
}
