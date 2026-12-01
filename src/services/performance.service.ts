import 'server-only';
import { deleteRow, execute, insertRow, query, queryOne, updateRow, WhereBuilder } from '@/lib/db';
import { AppError, ConflictError, ForbiddenError, NotFoundError } from '@/lib/errors';
import { notifyEmployee } from '@/lib/notify';
import { can } from '@/lib/permissions';
import { getAccessScope, inScope, scopeCondition, type AccessScope } from '@/lib/scope';
import type {
  PerformanceGoal,
  PerformanceGoalWithNames,
  PerformanceRating,
  PerformanceReviewWithNames,
  ReviewCycleWithStats,
  SelectOption,
  SessionUser,
} from '@/types';
import type {
  GoalProgressInput,
  ManagerReviewInput,
  PerformanceGoalInput,
  ReviewCycleInput,
  ReviewerAssignInput,
  SelfAssessmentInput,
} from '@/validations/performance';

/** Trong so diem: 30% tu danh gia, 70% quan ly */
export const SELF_SCORE_WEIGHT = 0.3;
export const MANAGER_SCORE_WEIGHT = 0.7;

/** Quy doi diem tong ket sang xep loai */
export function scoreToRating(score: number): PerformanceRating {
  if (score >= 90) return 'A';
  if (score >= 75) return 'B';
  if (score >= 60) return 'C';
  if (score >= 40) return 'D';
  return 'E';
}

/** Tinh diem tong ket tu diem tu danh gia va diem quan ly */
export function computeFinalScore(selfScore: number | null, managerScore: number): number {
  const raw = selfScore === null ? managerScore : selfScore * SELF_SCORE_WEIGHT + managerScore * MANAGER_SCORE_WEIGHT;
  return Math.round(raw * 100) / 100;
}

/** Muc do hoan thanh muc tieu theo trong so (%) */
export function weightedGoalAchievement(goals: Pick<PerformanceGoal, 'weight' | 'progress' | 'status'>[]): number | null {
  const active = goals.filter((g) => g.status !== 'cancelled');
  const totalWeight = active.reduce((s, g) => s + Number(g.weight), 0);
  if (active.length === 0) return null;
  if (totalWeight <= 0) return Math.round(active.reduce((s, g) => s + g.progress, 0) / active.length);
  return Math.round((active.reduce((s, g) => s + Number(g.weight) * g.progress, 0) / totalWeight) * 100) / 100;
}

/* ============================ KY DANH GIA ============================ */

const SELECT_CYCLE = `
  SELECT c.*,
    (SELECT COUNT(*) FROM performance_reviews r WHERE r.review_cycle_id = c.id) AS review_count,
    (SELECT COUNT(*) FROM performance_reviews r WHERE r.review_cycle_id = c.id AND r.status = 'completed') AS completed_count,
    (SELECT ROUND(AVG(r.final_score), 2) FROM performance_reviews r WHERE r.review_cycle_id = c.id AND r.final_score IS NOT NULL) AS average_score
  FROM review_cycles c`;

export async function listReviewCycles(filter: { status?: string; search?: string } = {}): Promise<ReviewCycleWithStats[]> {
  const w = new WhereBuilder();
  w.add('c.status = ?', filter.status);
  w.like(['c.name'], filter.search);
  return query<ReviewCycleWithStats>(`${SELECT_CYCLE} ${w.sql()} ORDER BY c.start_date DESC`, w.params);
}

export async function getReviewCycle(id: number): Promise<ReviewCycleWithStats> {
  const row = await queryOne<ReviewCycleWithStats>(`${SELECT_CYCLE} WHERE c.id = ?`, [id]);
  if (!row) throw new NotFoundError('Kỳ đánh giá');
  return row;
}

export async function reviewCycleOptions(): Promise<SelectOption[]> {
  const rows = await query<{ id: number; name: string }>('SELECT id, name FROM review_cycles ORDER BY start_date DESC');
  return rows.map((r) => ({ value: r.id, label: r.name }));
}

export async function createReviewCycle(input: ReviewCycleInput): Promise<number> {
  return insertRow('review_cycles', { ...input });
}

export async function updateReviewCycle(id: number, input: ReviewCycleInput): Promise<void> {
  await getReviewCycle(id);
  await updateRow('review_cycles', id, { ...input });
}

export async function deleteReviewCycle(id: number): Promise<void> {
  const cycle = await getReviewCycle(id);
  if (cycle.completed_count > 0) throw new ConflictError('Kỳ đánh giá đã có phiếu hoàn thành, không thể xóa');
  await deleteRow('review_cycles', id);
}

/**
 * Tao phieu danh gia cho tat ca nhan vien dang lam viec chua co phieu trong ky.
 * Nguoi danh gia = quan ly truc tiep. Tra ve so phieu tao moi.
 */
export async function generateReviews(cycleId: number): Promise<number> {
  const cycle = await getReviewCycle(cycleId);
  if (cycle.status === 'completed') throw new ConflictError('Kỳ đánh giá đã kết thúc');
  const employees = await query<{ id: number; manager_id: number | null }>(
    `SELECT e.id, e.manager_id FROM employees e
     WHERE e.deleted_at IS NULL AND e.status IN ('probation', 'active', 'on_leave')
       AND NOT EXISTS (SELECT 1 FROM performance_reviews r WHERE r.review_cycle_id = ? AND r.employee_id = e.id)`,
    [cycleId],
  );
  for (const e of employees) {
    await insertRow('performance_reviews', { review_cycle_id: cycleId, employee_id: e.id, reviewer_id: e.manager_id, status: 'draft' });
    await notifyEmployee(e.id, {
      title: 'Phiếu đánh giá hiệu suất mới',
      message: `Bạn có phiếu đánh giá trong kỳ "${cycle.name}". Vui lòng tự đánh giá.`,
      link: '/performance',
      type: 'info',
    });
  }
  if (employees.length > 0 && cycle.status === 'planned') {
    await updateRow('review_cycles', cycleId, { status: 'in_progress' });
  }
  return employees.length;
}

/* ============================ PHIEU DANH GIA ============================ */

const SELECT_REVIEW = `
  SELECT r.*, e.employee_code, e.full_name AS employee_name, d.name AS department_name,
    rv.full_name AS reviewer_name, c.name AS cycle_name
  FROM performance_reviews r
  JOIN employees e ON e.id = r.employee_id
  JOIN review_cycles c ON c.id = r.review_cycle_id
  LEFT JOIN departments d ON d.id = e.department_id
  LEFT JOIN employees rv ON rv.id = r.reviewer_id`;

/** Dieu kien loc phieu theo pham vi: nhan vien thay phieu cua minh + phieu minh la nguoi danh gia */
function reviewScopeCondition(scope: AccessScope, user: SessionUser): { clause: string; params: number[] } {
  const base = scopeCondition(scope, 'r.employee_id');
  if (!base.clause) return base;
  return { clause: `(${base.clause} OR r.reviewer_id = ?)`, params: [...base.params, user.employee_id ?? -1] };
}

export interface ReviewFilter {
  cycle_id?: number;
  status?: string;
  search?: string;
}

export async function listReviews(user: SessionUser, filter: ReviewFilter = {}): Promise<PerformanceReviewWithNames[]> {
  const scope = await getAccessScope(user, 'performance');
  const w = new WhereBuilder();
  const sc = reviewScopeCondition(scope, user);
  if (sc.clause) w.raw(sc.clause, ...sc.params);
  w.add('r.review_cycle_id = ?', filter.cycle_id);
  w.add('r.status = ?', filter.status);
  w.like(['e.full_name', 'e.employee_code'], filter.search);
  return query<PerformanceReviewWithNames>(`${SELECT_REVIEW} ${w.sql()} ORDER BY c.start_date DESC, e.full_name`, w.params);
}

export async function getReview(id: number): Promise<PerformanceReviewWithNames> {
  const row = await queryOne<PerformanceReviewWithNames>(`${SELECT_REVIEW} WHERE r.id = ?`, [id]);
  if (!row) throw new NotFoundError('Phiếu đánh giá');
  return row;
}

/** Quyen cua nguoi dung tren 1 phieu */
export interface ReviewPermissions {
  canView: boolean;
  canSelfAssess: boolean;
  canManagerReview: boolean;
  canFinalize: boolean;
  canAssignReviewer: boolean;
}

export async function getReviewPermissions(user: SessionUser, review: PerformanceReviewWithNames): Promise<ReviewPermissions> {
  const isHr = can(user.role, 'performance', 'manage');
  const isOwner = user.employee_id !== null && review.employee_id === user.employee_id;
  const isReviewer = user.employee_id !== null && review.reviewer_id === user.employee_id;
  const scope = await getAccessScope(user, 'performance');
  const teamManager = scope.kind === 'team' && !isOwner && inScope(scope, review.employee_id);
  const notCompleted = review.status !== 'completed';
  return {
    canView: isHr || isOwner || isReviewer || inScope(scope, review.employee_id),
    canSelfAssess: isOwner && (review.status === 'draft' || review.status === 'self_assessed'),
    canManagerReview: notCompleted && !isOwner && (isHr || isReviewer || teamManager),
    canFinalize: isHr && notCompleted && review.manager_score !== null,
    canAssignReviewer: isHr && notCompleted,
  };
}

async function loadWithPermissions(
  id: number,
  user: SessionUser,
): Promise<{ review: PerformanceReviewWithNames; perms: ReviewPermissions }> {
  const review = await getReview(id);
  const perms = await getReviewPermissions(user, review);
  if (!perms.canView) throw new ForbiddenError();
  return { review, perms };
}

export async function getReviewForUser(id: number, user: SessionUser): Promise<PerformanceReviewWithNames> {
  return (await loadWithPermissions(id, user)).review;
}

export async function submitSelfAssessment(id: number, user: SessionUser, input: SelfAssessmentInput): Promise<void> {
  const { review, perms } = await loadWithPermissions(id, user);
  if (!perms.canSelfAssess) throw new ForbiddenError('Bạn không thể tự đánh giá phiếu này ở trạng thái hiện tại');
  await updateRow('performance_reviews', id, { ...input, status: 'self_assessed' });
  if (review.reviewer_id) {
    await notifyEmployee(review.reviewer_id, {
      title: 'Nhân viên đã tự đánh giá',
      message: `${review.employee_name} đã hoàn thành tự đánh giá kỳ "${review.cycle_name}".`,
      link: `/performance/reviews/${id}`,
      type: 'approval',
    });
  }
}

export async function submitManagerReview(id: number, user: SessionUser, input: ManagerReviewInput): Promise<void> {
  const { review, perms } = await loadWithPermissions(id, user);
  if (!perms.canManagerReview) throw new ForbiddenError('Bạn không có quyền đánh giá phiếu này');
  const reviewerId = review.reviewer_id ?? user.employee_id;
  await updateRow('performance_reviews', id, { ...input, reviewer_id: reviewerId, status: 'manager_reviewed' });
  await notifyEmployee(review.employee_id, {
    title: 'Quản lý đã đánh giá hiệu suất của bạn',
    message: `Phiếu đánh giá kỳ "${review.cycle_name}" đã được quản lý chấm điểm.`,
    link: `/performance/reviews/${id}`,
    type: 'info',
  });
}

export async function finalizeReview(id: number, user: SessionUser): Promise<{ final_score: number; rating: PerformanceRating }> {
  const { review, perms } = await loadWithPermissions(id, user);
  if (!perms.canFinalize) {
    if (review.manager_score === null) throw new AppError('Phiếu chưa có điểm đánh giá của quản lý', 422);
    throw new ForbiddenError();
  }
  const finalScore = computeFinalScore(review.self_score, Number(review.manager_score));
  const rating = scoreToRating(finalScore);
  await execute(
    "UPDATE performance_reviews SET final_score = ?, rating = ?, status = 'completed', completed_at = NOW() WHERE id = ?",
    [finalScore, rating, id],
  );
  await notifyEmployee(review.employee_id, {
    title: 'Kết quả đánh giá hiệu suất',
    message: `Kỳ "${review.cycle_name}": ${finalScore} điểm, xếp loại ${rating}.`,
    link: `/performance/reviews/${id}`,
    type: 'success',
  });
  return { final_score: finalScore, rating };
}

export async function assignReviewer(id: number, user: SessionUser, input: ReviewerAssignInput): Promise<void> {
  const { perms } = await loadWithPermissions(id, user);
  if (!perms.canAssignReviewer) throw new ForbiddenError();
  await updateRow('performance_reviews', id, { reviewer_id: input.reviewer_id });
}

export async function deleteReview(id: number): Promise<void> {
  const review = await getReview(id);
  if (review.status === 'completed') throw new ConflictError('Phiếu đã hoàn thành, không thể xóa');
  await deleteRow('performance_reviews', id);
}

/* ============================ MUC TIEU / KPI ============================ */

const SELECT_GOAL = `
  SELECT g.*, e.employee_code, e.full_name AS employee_name, c.name AS cycle_name
  FROM performance_goals g
  JOIN employees e ON e.id = g.employee_id
  JOIN review_cycles c ON c.id = g.review_cycle_id`;

export interface GoalFilter {
  cycle_id?: number;
  employee_id?: number;
  status?: string;
}

export async function listGoals(user: SessionUser, filter: GoalFilter = {}): Promise<PerformanceGoalWithNames[]> {
  const scope = await getAccessScope(user, 'performance');
  const w = new WhereBuilder();
  const sc = scopeCondition(scope, 'g.employee_id');
  if (sc.clause) w.raw(sc.clause, ...sc.params);
  w.add('g.review_cycle_id = ?', filter.cycle_id);
  w.add('g.employee_id = ?', filter.employee_id);
  w.add('g.status = ?', filter.status);
  return query<PerformanceGoalWithNames>(`${SELECT_GOAL} ${w.sql()} ORDER BY c.start_date DESC, e.full_name, g.id`, w.params);
}

/** Muc tieu cua 1 nhan vien trong 1 ky (khong kiem tra quyen - goi sau khi da kiem tra) */
export async function listGoalsOfEmployee(cycleId: number, employeeId: number): Promise<PerformanceGoalWithNames[]> {
  return query<PerformanceGoalWithNames>(`${SELECT_GOAL} WHERE g.review_cycle_id = ? AND g.employee_id = ? ORDER BY g.id`, [
    cycleId,
    employeeId,
  ]);
}

export async function getGoal(id: number): Promise<PerformanceGoalWithNames> {
  const row = await queryOne<PerformanceGoalWithNames>(`${SELECT_GOAL} WHERE g.id = ?`, [id]);
  if (!row) throw new NotFoundError('Mục tiêu');
  return row;
}

/** HR hoac quan ly (voi nhan vien thuoc quyen, khong phai ban than) duoc tao/sua toan bo muc tieu */
export async function canManageGoalsOf(user: SessionUser, employeeId: number): Promise<boolean> {
  if (can(user.role, 'performance', 'manage')) return true;
  const scope = await getAccessScope(user, 'performance');
  return scope.kind === 'team' && employeeId !== user.employee_id && inScope(scope, employeeId);
}

export async function createGoal(user: SessionUser, input: PerformanceGoalInput): Promise<number> {
  if (!(await canManageGoalsOf(user, input.employee_id))) throw new ForbiddenError('Bạn không thể giao mục tiêu cho nhân viên này');
  await getReviewCycle(input.review_cycle_id);
  return insertRow('performance_goals', { ...input });
}

export async function updateGoal(id: number, user: SessionUser, input: PerformanceGoalInput): Promise<void> {
  const goal = await getGoal(id);
  if (!(await canManageGoalsOf(user, goal.employee_id))) throw new ForbiddenError();
  if (!(await canManageGoalsOf(user, input.employee_id))) throw new ForbiddenError();
  await updateRow('performance_goals', id, { ...input });
}

/** Nhan vien cap nhat tien do muc tieu cua chinh minh (hoac quan ly/HR) */
export async function updateGoalProgress(id: number, user: SessionUser, input: GoalProgressInput): Promise<void> {
  const goal = await getGoal(id);
  const isOwner = user.employee_id !== null && goal.employee_id === user.employee_id;
  if (!isOwner && !(await canManageGoalsOf(user, goal.employee_id))) throw new ForbiddenError();
  await updateRow('performance_goals', id, { ...input });
}

export async function deleteGoal(id: number, user: SessionUser): Promise<void> {
  const goal = await getGoal(id);
  if (!(await canManageGoalsOf(user, goal.employee_id))) throw new ForbiddenError();
  await deleteRow('performance_goals', id);
}
