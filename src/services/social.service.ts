import 'server-only';
import { execute, getPool, query, queryOne, queryScalar, type Queryable } from '@/lib/db';
import { AppError, ForbiddenError, NotFoundError } from '@/lib/errors';
import { todayString } from '@/lib/format';
import { notifyEmployee, notifyUser } from '@/lib/notify';
import { can } from '@/lib/permissions';
import type { SessionUser } from '@/types';
import {
  REACTIONS,
  type CultureSummary,
  type FeedPage,
  type FeedPost,
  type ReactionType,
  type SocialComment,
  type SocialPost,
} from '@/types/social';
import type { CommentInput, CreatePostInput } from '@/validations/social';
import { getSetting } from './settings.service';

/**
 * BANG TIN NOI BO
 * - Bai viet co the gui toan cong ty (target_department_id NULL) hoac rieng phong ban.
 * - Bai chuc mung sinh nhat / ky niem ngay vao lam / chao mung thanh vien moi duoc tao tu dong
 *   (generateCelebrationPosts) - idempotent nho celebration_key duy nhat.
 */

const PAGE_SIZE = 10;

function isManager(user: SessionUser): boolean {
  return can(user.role, 'social', 'manage');
}

async function myDepartmentId(user: SessionUser): Promise<number | null> {
  if (!user.employee_id) return null;
  const row = await queryOne<{ department_id: number | null }>('SELECT department_id FROM employees WHERE id = ?', [user.employee_id]);
  return row?.department_id ?? null;
}

// ------------------------------------------------------------------
// Bai chuc mung tu dong
// ------------------------------------------------------------------

/**
 * Tao bai chuc mung sinh nhat, ky niem ngay vao lam (>= 1 nam) va chao mung nhan vien moi cho ngay `date`.
 * An toan khi goi nhieu lan. Tra ve so bai moi tao. Nen goi hang ngay (tac vu dinh ky).
 */
export async function generateCelebrationPosts(date: string = todayString()): Promise<number> {
  if ((await getSetting('social.celebration_posts')) === 'false') return 0;
  const md = date.slice(5);
  const year = Number(date.slice(0, 4));
  const people = await query<{
    id: number;
    full_name: string;
    date_of_birth: string | null;
    hire_date: string;
    department_name: string | null;
    position_name: string | null;
  }>(
    `SELECT e.id, e.full_name, e.date_of_birth, e.hire_date, d.name AS department_name, p.name AS position_name
     FROM employees e
     LEFT JOIN departments d ON d.id = e.department_id
     LEFT JOIN positions p ON p.id = e.position_id
     WHERE e.deleted_at IS NULL AND e.status NOT IN ('resigned','terminated')
       AND (DATE_FORMAT(e.date_of_birth, '%m-%d') = ? OR DATE_FORMAT(e.hire_date, '%m-%d') = ?)`,
    [md, md],
  );
  let created = 0;
  for (const p of people) {
    const posts: { type: 'birthday' | 'anniversary' | 'welcome'; content: string; notify: string }[] = [];
    if (p.date_of_birth && p.date_of_birth.slice(5, 10) === md) {
      posts.push({
        type: 'birthday',
        content: `🎂 Hôm nay là sinh nhật của ${p.full_name}${p.department_name ? ` (${p.department_name})` : ''}! Chúc bạn tuổi mới thật nhiều sức khỏe, niềm vui và thành công. Cả nhà cùng gửi lời chúc nhé! 🎉`,
        notify: 'Chúc mừng sinh nhật! Đồng nghiệp đang gửi lời chúc cho bạn trên Bảng tin.',
      });
    }
    const hireMd = p.hire_date.slice(5, 10);
    const years = year - Number(p.hire_date.slice(0, 4));
    if (hireMd === md && years >= 1) {
      posts.push({
        type: 'anniversary',
        content: `🏅 Hôm nay ${p.full_name} tròn ${years} năm đồng hành cùng công ty${p.position_name ? ` ở vị trí ${p.position_name}` : ''}. Cảm ơn những đóng góp bền bỉ của bạn trong suốt ${years} năm qua!`,
        notify: `Chúc mừng ${years} năm gắn bó cùng công ty!`,
      });
    }
    if (p.hire_date.slice(0, 10) === date) {
      posts.push({
        type: 'welcome',
        content: `👋 Chào mừng ${p.full_name} gia nhập${p.department_name ? ` ${p.department_name}` : ' công ty'}${p.position_name ? ` với vai trò ${p.position_name}` : ''}! Mọi người cùng chào đón thành viên mới nhé.`,
        notify: 'Chào mừng bạn đến với công ty! Hãy xem lời chào của mọi người trên Bảng tin.',
      });
    }
    for (const post of posts) {
      const res = await execute(
        `INSERT IGNORE INTO social_posts (post_type, content, subject_employee_id, celebration_key, created_at)
         VALUES (?, ?, ?, ?, ?)`,
        [post.type, post.content, p.id, `${post.type}:${p.id}:${date}`, `${date} 07:00:00`],
      );
      if (res.affectedRows > 0) {
        created++;
        await notifyEmployee(p.id, { title: post.notify, link: '/social', type: 'success' });
      }
    }
  }
  return created;
}

declare global {
  // eslint-disable-next-line no-var
  var __hrmCelebrationDate: string | undefined;
}

/** Tao bai chuc mung cua hom nay o lan mo bang tin dau tien trong ngay (moi tien trinh) */
async function ensureTodayCelebrations(): Promise<void> {
  const today = todayString();
  if (globalThis.__hrmCelebrationDate === today) return;
  globalThis.__hrmCelebrationDate = today;
  try {
    await generateCelebrationPosts(today);
  } catch (err) {
    console.error('[SOCIAL] Tao bai chuc mung that bai', err);
  }
}

// ------------------------------------------------------------------
// Bang tin
// ------------------------------------------------------------------

const SELECT_POST = `
  SELECT sp.*, COALESCE(ae.full_name, au.full_name) AS author_name, ap.name AS author_position,
         se.full_name AS subject_name, td.name AS target_department_name
  FROM social_posts sp
  LEFT JOIN users au ON au.id = sp.author_user_id
  LEFT JOIN employees ae ON ae.id = sp.author_employee_id
  LEFT JOIN positions ap ON ap.id = ae.position_id
  LEFT JOIN employees se ON se.id = sp.subject_employee_id
  LEFT JOIN departments td ON td.id = sp.target_department_id`;

type PostRow = SocialPost & Pick<FeedPost, 'author_name' | 'author_position' | 'subject_name' | 'target_department_name'>;

/** Gan so binh luan, cam xuc, nguoi tha cam xuc va quyen xoa cho danh sach bai */
async function decorate(rows: PostRow[], user: SessionUser): Promise<FeedPost[]> {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const ph = ids.map(() => '?').join(',');
  const [comments, reactions] = await Promise.all([
    query<{ post_id: number; c: number }>(
      `SELECT post_id, COUNT(*) AS c FROM social_comments WHERE deleted_at IS NULL AND post_id IN (${ph}) GROUP BY post_id`,
      ids,
    ),
    query<{ post_id: number; user_id: number; reaction: ReactionType; name: string }>(
      `SELECT r.post_id, r.user_id, r.reaction, u.full_name AS name FROM social_reactions r
       JOIN users u ON u.id = r.user_id WHERE r.post_id IN (${ph}) ORDER BY r.created_at DESC`,
      ids,
    ),
  ]);
  const commentMap = new Map(comments.map((c) => [c.post_id, Number(c.c)]));
  const manage = isManager(user);
  return rows.map((r) => {
    const mine = reactions.filter((x) => x.post_id === r.id);
    const counts = Object.fromEntries(REACTIONS.map((k) => [k, mine.filter((x) => x.reaction === k).length])) as Record<ReactionType, number>;
    return {
      ...r,
      comment_count: commentMap.get(r.id) ?? 0,
      reaction_counts: counts,
      reactors: mine.slice(0, 20).map((x) => ({ name: x.name, reaction: x.reaction })),
      my_reaction: mine.find((x) => x.user_id === user.id)?.reaction ?? null,
      can_delete: manage || (r.author_user_id !== null && r.author_user_id === user.id),
    };
  });
}

export interface FeedQuery {
  scope: 'all' | 'department';
  cursor?: number | null;
}

/**
 * Bang tin: bai ghim dau tien (chi o trang dau), sau do bai moi nhat theo id giam dan.
 * Nguoi dung thay bai toan cong ty + bai cua phong ban minh; HR thay tat ca.
 */
export async function listFeed(user: SessionUser, q: FeedQuery): Promise<FeedPage> {
  await ensureTodayCelebrations();
  const deptId = await myDepartmentId(user);
  const where: string[] = ['sp.deleted_at IS NULL'];
  const params: (number | null)[] = [];
  if (q.scope === 'department') {
    if (!deptId) return { posts: [], next_cursor: null };
    where.push('(sp.target_department_id = ? OR sp.subject_employee_id IN (SELECT id FROM employees WHERE department_id = ?))');
    params.push(deptId, deptId);
  } else if (!isManager(user)) {
    where.push('(sp.target_department_id IS NULL OR sp.target_department_id = ?)');
    params.push(deptId ?? -1);
  }

  const pinned: PostRow[] = q.cursor
    ? []
    : await query<PostRow>(`${SELECT_POST} WHERE ${where.join(' AND ')} AND sp.is_pinned = 1 ORDER BY sp.id DESC LIMIT 5`, params);
  const streamWhere = [...where, 'sp.is_pinned = 0'];
  const streamParams: (number | null)[] = [...params];
  if (q.cursor) {
    streamWhere.push('sp.id < ?');
    streamParams.push(q.cursor);
  }
  const stream = await query<PostRow>(
    `${SELECT_POST} WHERE ${streamWhere.join(' AND ')} ORDER BY sp.id DESC LIMIT ?`,
    [...streamParams, PAGE_SIZE + 1],
  );
  const hasMore = stream.length > PAGE_SIZE;
  const page = stream.slice(0, PAGE_SIZE);
  return {
    posts: await decorate([...pinned, ...page], user),
    next_cursor: hasMore ? page[page.length - 1].id : null,
  };
}

/** Lay 1 bai (kiem tra quyen xem) */
async function getVisiblePost(id: number, user: SessionUser, conn: Queryable = getPool()): Promise<PostRow> {
  const row = await queryOne<PostRow>(`${SELECT_POST} WHERE sp.id = ? AND sp.deleted_at IS NULL`, [id], conn);
  if (!row) throw new NotFoundError('Bài viết');
  if (row.target_department_id && !isManager(user)) {
    const dept = await myDepartmentId(user);
    if (dept !== row.target_department_id) throw new NotFoundError('Bài viết');
  }
  return row;
}

export async function getFeedPost(id: number, user: SessionUser): Promise<FeedPost> {
  const [post] = await decorate([await getVisiblePost(id, user)], user);
  return post;
}

export async function createPost(user: SessionUser, input: CreatePostInput): Promise<number> {
  let target: number | null = null;
  if (input.department_only) {
    target = await myDepartmentId(user);
    if (!target) throw new AppError('Bạn chưa thuộc phòng ban nào, hãy đăng cho toàn công ty', 422);
  }
  const res = await execute(
    'INSERT INTO social_posts (author_user_id, author_employee_id, post_type, content, image_url, target_department_id) VALUES (?, ?, ?, ?, ?, ?)',
    [user.id, user.employee_id, 'post', input.content, input.image_url, target],
  );
  return res.insertId;
}

export async function deletePost(id: number, user: SessionUser): Promise<void> {
  const post = await getVisiblePost(id, user);
  if (!isManager(user) && post.author_user_id !== user.id) throw new ForbiddenError('Chỉ được xóa bài viết của chính mình');
  await execute('UPDATE social_posts SET deleted_at = NOW() WHERE id = ?', [id]);
}

export async function setPinned(id: number, user: SessionUser, pinned: boolean): Promise<void> {
  if (!isManager(user)) throw new ForbiddenError();
  await getVisiblePost(id, user);
  await execute('UPDATE social_posts SET is_pinned = ? WHERE id = ?', [pinned, id]);
}

/** Tha / doi / bo cam xuc. Thong bao cho tac gia khi co cam xuc moi */
export async function react(postId: number, user: SessionUser, reaction: ReactionType | null): Promise<void> {
  const post = await getVisiblePost(postId, user);
  if (reaction === null) {
    await execute('DELETE FROM social_reactions WHERE post_id = ? AND user_id = ?', [postId, user.id]);
    return;
  }
  const res = await execute(
    'INSERT INTO social_reactions (post_id, user_id, reaction) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE reaction = VALUES(reaction)',
    [postId, user.id, reaction],
  );
  // affectedRows = 1 khi them moi, 2 khi doi loai cam xuc
  if (res.affectedRows === 1 && post.author_user_id && post.author_user_id !== user.id) {
    await notifyUser(post.author_user_id, { title: `${user.full_name} đã bày tỏ cảm xúc về bài viết của bạn`, link: '/social', type: 'info' });
  }
}

export async function listComments(postId: number, user: SessionUser): Promise<SocialComment[]> {
  await getVisiblePost(postId, user);
  const manage = isManager(user);
  const rows = await query<Omit<SocialComment, 'can_delete'>>(
    `SELECT c.id, c.post_id, c.user_id, u.full_name AS user_name, c.content, c.created_at
     FROM social_comments c JOIN users u ON u.id = c.user_id
     WHERE c.post_id = ? AND c.deleted_at IS NULL ORDER BY c.id`,
    [postId],
  );
  return rows.map((c) => ({ ...c, can_delete: manage || c.user_id === user.id }));
}

export async function addComment(postId: number, user: SessionUser, input: CommentInput): Promise<number> {
  const post = await getVisiblePost(postId, user);
  const res = await execute('INSERT INTO social_comments (post_id, user_id, content) VALUES (?, ?, ?)', [postId, user.id, input.content]);
  const excerpt = input.content.length > 120 ? `${input.content.slice(0, 117)}...` : input.content;
  if (post.author_user_id && post.author_user_id !== user.id) {
    await notifyUser(post.author_user_id, { title: `${user.full_name} đã bình luận bài viết của bạn`, message: excerpt, link: '/social', type: 'info' });
  } else if (!post.author_user_id && post.subject_employee_id && post.subject_employee_id !== user.employee_id) {
    // Bai chuc mung tu dong: bao cho nguoi duoc chuc mung
    await notifyEmployee(post.subject_employee_id, { title: `${user.full_name} đã gửi lời chúc tới bạn`, message: excerpt, link: '/social', type: 'success' });
  }
  return res.insertId;
}

export async function deleteComment(commentId: number, user: SessionUser): Promise<void> {
  const c = await queryOne<{ user_id: number }>('SELECT user_id FROM social_comments WHERE id = ? AND deleted_at IS NULL', [commentId]);
  if (!c) throw new NotFoundError('Bình luận');
  if (!isManager(user) && c.user_id !== user.id) throw new ForbiddenError('Chỉ được xóa bình luận của chính mình');
  await execute('UPDATE social_comments SET deleted_at = NOW() WHERE id = ?', [commentId]);
}

// ------------------------------------------------------------------
// Tom tat cho bang dieu khien
// ------------------------------------------------------------------

/** Bai viet tuan nay, nhan vien cua thang (dang dan dau / da chien thang), top diem thang nay */
export async function getCultureSummary(): Promise<CultureSummary> {
  const today = todayString();
  const d = new Date(`${today}T00:00:00Z`);
  const monday = new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * 86400000).toISOString().slice(0, 10);
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  const [posts, campaign, top] = await Promise.all([
    queryScalar<number>('SELECT COUNT(*) FROM social_posts WHERE deleted_at IS NULL AND created_at >= ?', [monday]),
    queryOne<{ id: number; year: number; month: number; status: 'nominating' | 'voting' | 'closed'; winner: string | null }>(
      `SELECT c.id, c.year, c.month, c.status, w.full_name AS winner FROM eom_campaigns c
       LEFT JOIN employees w ON w.id = c.winner_employee_id
       WHERE (c.year = ? AND c.month = ?) OR c.status = 'closed' ORDER BY (c.year = ? AND c.month = ?) DESC, c.year DESC, c.month DESC LIMIT 1`,
      [year, month, year, month],
    ),
    query<{ employee_id: number; full_name: string; points: number }>(
      `SELECT e.id AS employee_id, e.full_name, SUM(p.points) AS points FROM points_ledger p JOIN employees e ON e.id = p.employee_id
       WHERE p.points > 0 AND p.source_type <> 'redemption_refund' AND p.created_at >= ?
       GROUP BY e.id, e.full_name ORDER BY points DESC LIMIT 3`,
      [`${today.slice(0, 7)}-01`],
    ),
  ]);
  let eom: CultureSummary['eom'] = null;
  if (campaign) {
    const votes = Number((await queryScalar<number>('SELECT COUNT(*) FROM eom_votes WHERE campaign_id = ?', [campaign.id])) ?? 0);
    let leader = campaign.winner;
    if (!leader && campaign.status !== 'closed') {
      const top1 = await queryOne<{ full_name: string }>(
        `SELECT e.full_name FROM eom_votes v JOIN employees e ON e.id = v.nominee_employee_id
         WHERE v.campaign_id = ? GROUP BY e.id, e.full_name ORDER BY COUNT(*) DESC, MAX(v.created_at) ASC LIMIT 1`,
        [campaign.id],
      );
      leader = top1?.full_name ?? null;
    }
    eom = { year: campaign.year, month: campaign.month, status: campaign.status, vote_count: votes, leader_or_winner: leader };
  }
  return {
    posts_this_week: Number(posts ?? 0),
    eom,
    top_points_this_month: top.map((t) => ({ ...t, points: Number(t.points) })),
  };
}
