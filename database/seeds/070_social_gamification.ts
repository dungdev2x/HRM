/**
 * Du lieu mau: bang tin noi bo, nhan vien cua thang, diem thuong & doi qua - fork Q1.
 */
import type { Connection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

function isoDaysAgo(n: number): string {
  const d = new Date(Date.now() - n * 86400000);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function at(n: number, time = '09:00:00'): string {
  return `${isoDaysAgo(n)} ${time}`;
}

export default async function seedSocialGamification(conn: Connection): Promise<void> {
  const [empRows] = await conn.query<RowDataPacket[]>('SELECT id, employee_code, full_name, date_of_birth, hire_date FROM employees');
  const emp = new Map(empRows.map((r) => [String(r.employee_code), r]));
  const eid = (code: string): number => Number(emp.get(code)?.id ?? 0);
  const [userRows] = await conn.query<RowDataPacket[]>('SELECT id, email, employee_id FROM users');
  const uidByEmail = (email: string): number | null => Number(userRows.find((u) => u.email === email)?.id ?? 0) || null;
  const uidByEmp = (code: string): number | null => Number(userRows.find((u) => Number(u.employee_id) === eid(code))?.id ?? 0) || null;
  const hr = uidByEmail('hr@hrm.local');
  const admin = uidByEmail('admin@hrm.local');
  const staff = uidByEmail('nhanvien@hrm.local');
  const manager = uidByEmail('quanly@hrm.local');
  const accountant = uidByEmail('ketoan@hrm.local');
  const voters = [admin, hr, manager, accountant, staff].filter((x): x is number => !!x);

  const insertPost = async (row: Record<string, string | number | null>): Promise<number> => {
    const cols = Object.keys(row);
    const [res] = await conn.query<ResultSetHeader>(
      `INSERT INTO social_posts (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`,
      cols.map((c) => row[c]),
    );
    return res.insertId;
  };

  // ---- 1. Bang tin ----
  const posts: number[] = [];
  posts.push(
    await insertPost({
      author_user_id: hr,
      author_employee_id: eid('NV0002'),
      post_type: 'announcement',
      content:
        '📣 Chào mừng mọi người đến với Bảng tin nội bộ! Đây là nơi chia sẻ tin vui, ghi nhận đồng nghiệp và cập nhật hoạt động của công ty. Hãy giữ không khí thân thiện và tích cực nhé 💙',
      is_pinned: 1,
      created_at: at(20, '08:30:00'),
    }),
  );
  posts.push(
    await insertPost({
      author_user_id: manager,
      author_employee_id: eid('NV0004'),
      post_type: 'post',
      content: 'Phòng CNTT vừa hoàn thành nâng cấp hệ thống máy chủ cuối tuần qua, hiệu năng tăng gần 40%. Cảm ơn cả team đã thức khuya cùng nhau! 🚀',
      created_at: at(12, '17:45:00'),
    }),
  );
  posts.push(
    await insertPost({
      author_user_id: uidByEmp('NV0010'),
      author_employee_id: eid('NV0010'),
      post_type: 'post',
      content: 'Phòng Kinh doanh chốt thành công hợp đồng lớn nhất quý với khách hàng ABC 🎉 Tối thứ Sáu này cả phòng đi liên hoan, mời mọi người ghé chung vui!',
      created_at: at(8, '10:15:00'),
    }),
  );
  posts.push(
    await insertPost({
      author_user_id: staff,
      author_employee_id: eid('NV0007'),
      post_type: 'post',
      content: 'Mình vừa hoàn thành khóa An toàn thông tin nội bộ. Rất bổ ích, mọi người nên đăng ký học sớm nhé! 🔐',
      created_at: at(5, '14:20:00'),
    }),
  );
  // Bai chuc mung tu dong (sinh nhat + ky niem ngay vao lam) - dung celebration_key nhu tac vu that
  const bdayCode = 'NV0008';
  const bday = isoDaysAgo(2);
  posts.push(
    await insertPost({
      post_type: 'birthday',
      content: `🎂 Hôm nay là sinh nhật của ${String(emp.get(bdayCode)?.full_name ?? 'đồng nghiệp')} (Công nghệ thông tin)! Chúc bạn tuổi mới thật nhiều sức khỏe, niềm vui và thành công. Cả nhà cùng gửi lời chúc nhé! 🎉`,
      subject_employee_id: eid(bdayCode),
      celebration_key: `birthday:${eid(bdayCode)}:${bday}`,
      created_at: `${bday} 07:00:00`,
    }),
  );
  const annCode = 'NV0002';
  const annDay = isoDaysAgo(3);
  const annYears = Number(annDay.slice(0, 4)) - Number(String(emp.get(annCode)?.hire_date ?? '2016').slice(0, 4));
  posts.push(
    await insertPost({
      post_type: 'anniversary',
      content: `🏅 Hôm nay ${String(emp.get(annCode)?.full_name ?? 'đồng nghiệp')} tròn ${annYears} năm đồng hành cùng công ty ở vị trí Trưởng phòng Nhân sự. Cảm ơn những đóng góp bền bỉ của bạn trong suốt ${annYears} năm qua!`,
      subject_employee_id: eid(annCode),
      celebration_key: `anniversary:${eid(annCode)}:${annDay}`,
      created_at: `${annDay} 07:00:00`,
    }),
  );
  posts.push(
    await insertPost({
      post_type: 'welcome',
      content: '👋 Chào mừng Cao Đình Tuấn gia nhập Công nghệ thông tin với vai trò Lập trình viên! Mọi người cùng chào đón thành viên mới nhé.',
      subject_employee_id: eid('NV0015'),
      celebration_key: `welcome:${eid('NV0015')}:seed`,
      created_at: at(27, '07:00:00'),
    }),
  );
  posts.push(
    await insertPost({
      author_user_id: uidByEmp('NV0013'),
      author_employee_id: eid('NV0013'),
      post_type: 'post',
      content: 'Chiến dịch video ngắn tháng này đạt 1 triệu lượt xem 📈 Cảm ơn mọi người đã chia sẻ!',
      created_at: at(1, '16:00:00'),
    }),
  );

  // Binh luan & cam xuc
  const comments: [number, number | null, string][] = [
    [posts[1], admin, 'Tuyệt vời, cảm ơn team CNTT! 👏'],
    [posts[2], hr, 'Chúc mừng phòng Kinh doanh!'],
    [posts[2], staff, 'Đỉnh quá ạ 🎉'],
    [posts[4], manager, 'Chúc mừng sinh nhật em, tuổi mới nhiều thành công nhé! 🎂'],
    [posts[4], staff, 'Happy birthday chị Mai! 🎉'],
    [posts[5], admin, `Cảm ơn chị đã gắn bó với công ty ${annYears} năm qua!`],
  ];
  for (const [postId, userId, content] of comments) {
    if (!userId) continue;
    await conn.query('INSERT INTO social_comments (post_id, user_id, content, created_at) VALUES (?, ?, ?, NOW())', [postId, userId, content]);
  }
  const reactionKinds = ['like', 'love', 'celebrate', 'clap'];
  for (const [i, postId] of posts.entries()) {
    for (const [j, userId] of voters.entries()) {
      if ((i + j) % 3 === 0) continue;
      await conn.query('INSERT IGNORE INTO social_reactions (post_id, user_id, reaction) VALUES (?, ?, ?)', [postId, userId, reactionKinds[(i + j) % 4]]);
    }
  }

  // ---- 2. Nhan vien cua thang ----
  const now = new Date();
  const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const winnerCode = 'NV0007';
  const [prevCampaign] = await conn.query<ResultSetHeader>(
    "INSERT INTO eom_campaigns (year, month, status, opens_at, closes_at, winner_employee_id, winner_reason, created_by) VALUES (?, ?, 'closed', ?, ?, ?, ?, ?)",
    [
      prev.getFullYear(),
      prev.getMonth() + 1,
      `${prev.getFullYear()}-${pad(prev.getMonth() + 1)}-01 08:00:00`,
      `${prev.getFullYear()}-${pad(prev.getMonth() + 1)}-28 17:00:00`,
      eid(winnerCode),
      'Chủ động xử lý sự cố máy chủ lúc nửa đêm, hệ thống hoạt động lại chỉ sau 20 phút.',
      hr,
    ],
  );
  const prevVotes: [number | null, string, string][] = [
    [admin, winnerCode, 'Xử lý sự cố máy chủ cực nhanh và chủ động.'],
    [hr, winnerCode, 'Luôn hỗ trợ mọi phòng ban về kỹ thuật.'],
    [manager, winnerCode, 'Hoàn thành nâng cấp hệ thống trước hạn.'],
    [accountant, 'NV0011', 'Chăm sóc khách hàng rất tận tâm.'],
  ];
  for (const [voter, code, reason] of prevVotes) {
    if (!voter) continue;
    await conn.query('INSERT INTO eom_votes (campaign_id, voter_user_id, nominee_employee_id, reason) VALUES (?, ?, ?, ?)', [
      prevCampaign.insertId,
      voter,
      eid(code),
      reason,
    ]);
  }
  const eomPost = await insertPost({
    author_user_id: hr,
    post_type: 'employee_of_month',
    content: `🏆 Chúc mừng ${String(emp.get(winnerCode)?.full_name)} (Công nghệ thông tin) — Nhân viên của tháng ${prev.getMonth() + 1}/${prev.getFullYear()} với 3 phiếu bình chọn! Cảm ơn những đóng góp nổi bật của bạn.\n\n“Chủ động xử lý sự cố máy chủ lúc nửa đêm, hệ thống hoạt động lại chỉ sau 20 phút.”`,
    subject_employee_id: eid(winnerCode),
    is_pinned: 1,
    created_at: `${prev.getFullYear()}-${pad(prev.getMonth() + 1)}-28 17:05:00`,
  });
  await conn.query('UPDATE eom_campaigns SET announced_post_id = ? WHERE id = ?', [eomPost, prevCampaign.insertId]);

  const [curCampaign] = await conn.query<ResultSetHeader>("INSERT INTO eom_campaigns (year, month, status) VALUES (?, ?, 'voting')", [
    now.getFullYear(),
    now.getMonth() + 1,
  ]);
  const curVotes: [number | null, string, string][] = [
    [admin, 'NV0010', 'Chốt hợp đồng lớn nhất quý.'],
    [hr, 'NV0013', 'Chiến dịch video đạt 1 triệu lượt xem.'],
    [manager, 'NV0010', 'Dẫn dắt đội kinh doanh vượt chỉ tiêu.'],
  ];
  for (const [voter, code, reason] of curVotes) {
    if (!voter) continue;
    await conn.query('INSERT INTO eom_votes (campaign_id, voter_user_id, nominee_employee_id, reason) VALUES (?, ?, ?, ?)', [
      curCampaign.insertId,
      voter,
      eid(code),
      reason,
    ]);
  }

  // ---- 3. Diem thuong & qua ----
  const rewards: [string, string, number, number | null, number][] = [
    ['Voucher cà phê 50.000đ', 'Dùng tại các chuỗi cà phê liên kết', 200, null, 1],
    ['Voucher ăn trưa 100.000đ', 'Áp dụng tại căng tin hoặc nhà hàng đối tác', 350, null, 2],
    ['Áo thun đồng phục phiên bản giới hạn', 'Áo thun cotton in logo công ty', 500, 30, 3],
    ['Bình giữ nhiệt khắc tên', 'Bình inox 500ml, khắc tên theo yêu cầu', 800, 20, 4],
    ['Nửa ngày nghỉ phép thưởng', 'Cộng 0,5 ngày vào quỹ phép năm', 1000, null, 5],
    ['Tai nghe không dây', 'Tai nghe Bluetooth chống ồn', 2500, 5, 6],
    ['Thẻ quà tặng 500.000đ', 'Thẻ mua sắm tại hệ thống siêu thị', 3000, 10, 7],
  ];
  const rewardIds: number[] = [];
  for (const [name, description, cost, stock, order] of rewards) {
    const [r] = await conn.query<ResultSetHeader>(
      'INSERT INTO reward_items (name, description, points_cost, stock, is_active, sort_order) VALUES (?, ?, ?, ?, 1, ?)',
      [name, description, cost, stock, order],
    );
    rewardIds.push(r.insertId);
  }
  const ledger: [string, number, string, string, string, number][] = [
    [winnerCode, 500, `Nhân viên của tháng ${prev.getMonth() + 1}/${prev.getFullYear()}`, 'employee_of_month', `eom:${prev.getFullYear()}-${prev.getMonth() + 1}`, 25],
    ['NV0007', 120, 'Thưởng đóng góp sáng kiến cải tiến quy trình', 'manual', 'seed:1', 40],
    ['NV0010', 300, 'Thưởng vượt chỉ tiêu doanh số quý', 'manual', 'seed:2', 35],
    ['NV0013', 150, 'Thưởng chiến dịch truyền thông nổi bật', 'manual', 'seed:3', 15],
    ['NV0008', 80, 'Hỗ trợ đào tạo nhân viên mới', 'manual', 'seed:4', 10],
    ['NV0005', 60, 'Hoàn thành hồ sơ BHXH đúng hạn', 'manual', 'seed:5', 20],
  ];
  for (const [code, points, reason, source, key, daysAgo] of ledger) {
    await conn.query(
      'INSERT IGNORE INTO points_ledger (employee_id, points, reason, source_type, source_key, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [eid(code), points, reason, source, key, hr, at(daysAgo)],
    );
  }
  // 2 yeu cau doi qua: 1 da trao, 1 dang cho
  const redemptions: [string, number, string, number][] = [
    ['NV0007', 0, 'delivered', 18],
    ['NV0010', 1, 'pending', 2],
  ];
  for (const [code, idx, status, daysAgo] of redemptions) {
    const cost = rewards[idx][2];
    const [r] = await conn.query<ResultSetHeader>(
      'INSERT INTO reward_redemptions (employee_id, reward_item_id, points_cost, status, handled_by, handled_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [eid(code), rewardIds[idx], cost, status, status === 'pending' ? null : hr, status === 'pending' ? null : at(daysAgo - 1), at(daysAgo)],
    );
    await conn.query(
      "INSERT INTO points_ledger (employee_id, points, reason, source_type, source_key, created_at) VALUES (?, ?, ?, 'redemption', ?, ?)",
      [eid(code), -cost, `Đổi quà: ${rewards[idx][0]}`, `redeem:${r.insertId}`, at(daysAgo)],
    );
  }
}
