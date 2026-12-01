import 'server-only';
import { execute, query, queryOne, transaction } from '@/lib/db';
import { AppError, ConflictError, ForbiddenError, NotFoundError } from '@/lib/errors';
import { todayString } from '@/lib/format';
import { notifyAllUsers, notifyEmployee } from '@/lib/notify';
import { can } from '@/lib/permissions';
import type { SelectOption, SessionUser } from '@/types';
import type { EomCampaign, EomCampaignWithStats, EomMyVote, EomResult } from '@/types/social';
import type { CloseCampaignInput, VoteInput } from '@/validations/social';
import { awardPoints, getPointsRules } from './points.service';
import { getSetting } from './settings.service';

/**
 * BINH CHON NHAN VIEN CUA THANG
 * - Moi thang 1 dot (tu tao khi mo trang). Moi nguoi 1 phieu (doi duoc khi dot con mo), khong tu bau cho minh.
 * - HR ket thuc dot: nguoi nhieu phieu nhat thang (hoa: ai dat so phieu som hon), HR co the chon nguoi khac.
 *   Tu dong dang bai vinh danh len bang tin, cong diem thuong va thong bao.
 */

const SELECT_CAMPAIGN = `
  SELECT c.*, (SELECT COUNT(*) FROM eom_votes v WHERE v.campaign_id = c.id) AS vote_count,
         w.full_name AS winner_name, wd.name AS winner_department, wp.name AS winner_position
  FROM eom_campaigns c
  LEFT JOIN employees w ON w.id = c.winner_employee_id
  LEFT JOIN departments wd ON wd.id = w.department_id
  LEFT JOIN positions wp ON wp.id = w.position_id`;

function normalize(c: EomCampaignWithStats): EomCampaignWithStats {
  return { ...c, vote_count: Number(c.vote_count) };
}

export async function getCampaign(id: number): Promise<EomCampaignWithStats> {
  const c = await queryOne<EomCampaignWithStats>(`${SELECT_CAMPAIGN} WHERE c.id = ?`, [id]);
  if (!c) throw new NotFoundError('Đợt bình chọn');
  return normalize(c);
}

/** Dot binh chon cua thang hien tai (tao neu chua co) */
export async function getOrCreateCurrentCampaign(): Promise<EomCampaignWithStats> {
  const today = todayString();
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  await execute("INSERT IGNORE INTO eom_campaigns (year, month, status) VALUES (?, ?, 'voting')", [year, month]);
  const c = await queryOne<EomCampaignWithStats>(`${SELECT_CAMPAIGN} WHERE c.year = ? AND c.month = ?`, [year, month]);
  if (!c) throw new NotFoundError('Đợt bình chọn');
  return normalize(c);
}

/** Cac dot da ket thuc co nguoi chien thang (bang vinh danh) */
export async function listPastWinners(limit = 12): Promise<EomCampaignWithStats[]> {
  const rows = await query<EomCampaignWithStats>(
    `${SELECT_CAMPAIGN} WHERE c.status = 'closed' AND c.winner_employee_id IS NOT NULL ORDER BY c.year DESC, c.month DESC LIMIT ?`,
    [limit],
  );
  return rows.map(normalize);
}

/** Cac dot chua ket thuc cua thang truoc (de HR dong lai) */
export async function listOpenCampaigns(): Promise<EomCampaignWithStats[]> {
  const rows = await query<EomCampaignWithStats>(`${SELECT_CAMPAIGN} WHERE c.status <> 'closed' ORDER BY c.year DESC, c.month DESC`);
  return rows.map(normalize);
}

export async function getResults(campaignId: number): Promise<EomResult[]> {
  const rows = await query<EomResult>(
    `SELECT e.id AS employee_id, e.full_name, d.name AS department_name, COUNT(*) AS votes, MAX(v.created_at) AS last_vote_at
     FROM eom_votes v
     JOIN employees e ON e.id = v.nominee_employee_id
     LEFT JOIN departments d ON d.id = e.department_id
     WHERE v.campaign_id = ?
     GROUP BY e.id, e.full_name, d.name
     ORDER BY votes DESC, last_vote_at ASC`,
    [campaignId],
  );
  return rows.map((r) => ({ ...r, votes: Number(r.votes) }));
}

/** Ly do binh chon (an danh nguoi bau) cho 1 ung vien - chi hien khi duoc xem ket qua */
export async function getReasons(campaignId: number, employeeId: number): Promise<string[]> {
  const rows = await query<{ reason: string }>(
    'SELECT reason FROM eom_votes WHERE campaign_id = ? AND nominee_employee_id = ? ORDER BY created_at DESC LIMIT 20',
    [campaignId, employeeId],
  );
  return rows.map((r) => r.reason);
}

export async function getMyVote(campaignId: number, userId: number): Promise<EomMyVote | null> {
  return queryOne<EomMyVote>(
    `SELECT v.nominee_employee_id, e.full_name AS nominee_name, v.reason, v.created_at
     FROM eom_votes v JOIN employees e ON e.id = v.nominee_employee_id
     WHERE v.campaign_id = ? AND v.voter_user_id = ?`,
    [campaignId, userId],
  );
}

/** HR luon xem duoc; nguoi khac xem khi dot da ket thuc hoac cau hinh cho phep */
export async function canSeeResults(user: SessionUser, campaign: EomCampaign): Promise<boolean> {
  if (can(user.role, 'social', 'manage') || campaign.status === 'closed') return true;
  return (await getSetting('social.show_live_results')) === 'true';
}

/** Lua chon dong nghiep de binh chon (tru ban than) */
export async function nomineeOptions(user: SessionUser): Promise<SelectOption[]> {
  const rows = await query<{ id: number; full_name: string; department_name: string | null }>(
    `SELECT e.id, e.full_name, d.name AS department_name FROM employees e
     LEFT JOIN departments d ON d.id = e.department_id
     WHERE e.deleted_at IS NULL AND e.status NOT IN ('resigned','terminated') AND e.id <> ?
     ORDER BY e.full_name`,
    [user.employee_id ?? -1],
  );
  return rows.map((r) => ({ value: r.id, label: r.department_name ? `${r.full_name} — ${r.department_name}` : r.full_name }));
}

/** Bau / doi phieu (moi nguoi 1 phieu cho moi dot) */
export async function vote(campaignId: number, user: SessionUser, input: VoteInput): Promise<void> {
  const c = await getCampaign(campaignId);
  if (c.status !== 'voting') throw new ConflictError('Đợt bình chọn không mở');
  if (user.employee_id && input.nominee_employee_id === user.employee_id) {
    throw new AppError('Không thể tự bình chọn cho chính mình', 422, { nominee_employee_id: ['Hãy chọn một đồng nghiệp khác'] });
  }
  const nominee = await queryOne<{ id: number }>(
    "SELECT id FROM employees WHERE id = ? AND deleted_at IS NULL AND status NOT IN ('resigned','terminated')",
    [input.nominee_employee_id],
  );
  if (!nominee) throw new AppError('Nhân viên không hợp lệ', 422, { nominee_employee_id: ['Nhân viên không tồn tại hoặc đã nghỉ việc'] });
  await execute(
    `INSERT INTO eom_votes (campaign_id, voter_user_id, nominee_employee_id, reason) VALUES (?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE nominee_employee_id = VALUES(nominee_employee_id), reason = VALUES(reason), created_at = NOW()`,
    [campaignId, user.id, input.nominee_employee_id, input.reason],
  );
}

export async function withdrawVote(campaignId: number, user: SessionUser): Promise<void> {
  const c = await getCampaign(campaignId);
  if (c.status !== 'voting') throw new ConflictError('Đợt bình chọn không mở');
  await execute('DELETE FROM eom_votes WHERE campaign_id = ? AND voter_user_id = ?', [campaignId, user.id]);
}

/**
 * HR ket thuc dot binh chon: chon nguoi thang, dang bai vinh danh, cong diem, thong bao.
 * Tra ve id nguoi thang (null neu khong co phieu nao va HR khong chon).
 */
export async function closeCampaign(campaignId: number, user: SessionUser, input: CloseCampaignInput): Promise<number | null> {
  if (!can(user.role, 'social', 'manage')) throw new ForbiddenError();
  const c = await getCampaign(campaignId);
  if (c.status === 'closed') throw new ConflictError('Đợt bình chọn đã kết thúc');
  const results = await getResults(campaignId);
  const winnerId = input.winner_employee_id ?? results[0]?.employee_id ?? null;
  const winner = winnerId
    ? await queryOne<{ id: number; full_name: string; department_name: string | null }>(
        `SELECT e.id, e.full_name, d.name AS department_name FROM employees e LEFT JOIN departments d ON d.id = e.department_id WHERE e.id = ?`,
        [winnerId],
      )
    : null;
  if (winnerId && !winner) throw new NotFoundError('Nhân viên');
  const votes = results.find((r) => r.employee_id === winnerId)?.votes ?? 0;
  const rules = await getPointsRules();

  await transaction(async (conn) => {
    let postId: number | null = null;
    if (winner) {
      const reason = input.winner_reason ? `\n\n“${input.winner_reason}”` : '';
      const content = `🏆 Chúc mừng ${winner.full_name}${winner.department_name ? ` (${winner.department_name})` : ''} — Nhân viên của tháng ${c.month}/${c.year}${votes ? ` với ${votes} phiếu bình chọn` : ''}! Cảm ơn những đóng góp nổi bật của bạn.${reason}`;
      const post = await execute(
        "INSERT INTO social_posts (author_user_id, post_type, content, subject_employee_id, is_pinned) VALUES (?, 'employee_of_month', ?, ?, 1)",
        [user.id, content, winner.id],
        conn,
      );
      postId = post.insertId;
      // Bo ghim bai vinh danh cu
      await execute(
        "UPDATE social_posts SET is_pinned = 0 WHERE post_type = 'employee_of_month' AND id <> ?",
        [postId],
        conn,
      );
      await awardPoints(
        {
          employeeId: winner.id,
          points: rules.employee_of_month,
          reason: `Nhân viên của tháng ${c.month}/${c.year}`,
          sourceType: 'employee_of_month',
          sourceKey: `eom:${c.year}-${c.month}`,
          createdBy: user.id,
        },
        conn,
      );
    }
    await execute(
      "UPDATE eom_campaigns SET status = 'closed', closes_at = NOW(), winner_employee_id = ?, winner_reason = ?, announced_post_id = ? WHERE id = ?",
      [winner?.id ?? null, input.winner_reason, postId, campaignId],
      conn,
    );
  });

  if (winner) {
    await notifyEmployee(winner.id, {
      title: `🏆 Bạn là Nhân viên của tháng ${c.month}/${c.year}!`,
      message: `Bạn được cộng ${rules.employee_of_month} điểm thưởng. Cảm ơn những đóng góp của bạn!`,
      link: '/social/employee-of-month',
      type: 'success',
      email: true,
    });
    await notifyAllUsers({
      title: `Nhân viên của tháng ${c.month}/${c.year}: ${winner.full_name}`,
      link: '/social',
      type: 'info',
      email: false,
    });
  }
  return winner?.id ?? null;
}
