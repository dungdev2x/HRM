import 'server-only';
import { execute, insertRow, query, queryOne, transaction, WhereBuilder } from '@/lib/db';
import { AppError, ConflictError, ForbiddenError, NotFoundError } from '@/lib/errors';
import { todayString } from '@/lib/format';
import { notifyEmployee, notifyRoles } from '@/lib/notify';
import { can } from '@/lib/permissions';
import { getAccessScope, inScope, scopeCondition } from '@/lib/scope';
import type { SessionUser } from '@/types';
import {
  PROBATION_CRITERIA,
  PROBATION_DECISION_LABELS,
  type ProbationCriteriaScores,
  type ProbationEmployee,
  type ProbationReviewWithNames,
} from '@/types/onboarding';
import type { CreateProbationReviewInput, ManagerProbationInput, ProbationDecisionInput } from '@/validations/onboarding';
import { getNumberSetting } from './settings.service';

const SELECT_REVIEW = `
  SELECT r.*, e.employee_code, e.full_name AS employee_name, e.hire_date, d.name AS department_name, p.name AS position_name,
         rv.full_name AS reviewer_name, u.full_name AS decider_name
  FROM probation_reviews r
  JOIN employees e ON e.id = r.employee_id
  LEFT JOIN departments d ON d.id = e.department_id
  LEFT JOIN positions p ON p.id = e.position_id
  LEFT JOIN employees rv ON rv.id = r.reviewer_employee_id
  LEFT JOIN users u ON u.id = r.decided_by`;

/** Nhan vien dang thu viec + phieu danh gia moi nhat (theo pham vi quyen) */
export async function listProbationEmployees(user: SessionUser): Promise<ProbationEmployee[]> {
  const w = new WhereBuilder();
  w.raw("e.deleted_at IS NULL AND e.status = 'probation'");
  const sc = scopeCondition(await getAccessScope(user, 'onboarding'), 'e.id');
  if (sc.clause) w.raw(sc.clause, ...sc.params);
  return query<ProbationEmployee>(
    `SELECT e.id, e.employee_code, e.full_name, d.name AS department_name, m.full_name AS manager_name, e.hire_date, e.probation_end_date,
       DATEDIFF(e.probation_end_date, CURDATE()) AS days_left,
       (SELECT r.id FROM probation_reviews r WHERE r.employee_id = e.id AND r.status <> 'cancelled' ORDER BY r.id DESC LIMIT 1) AS review_id,
       (SELECT r.status FROM probation_reviews r WHERE r.employee_id = e.id AND r.status <> 'cancelled' ORDER BY r.id DESC LIMIT 1) AS review_status
     FROM employees e
     LEFT JOIN departments d ON d.id = e.department_id
     LEFT JOIN employees m ON m.id = e.manager_id
     ${w.sql()} ORDER BY e.probation_end_date IS NULL, e.probation_end_date`,
    w.params,
  );
}

export interface ProbationReviewFilter {
  status?: string;
}

export async function listProbationReviews(filter: ProbationReviewFilter, user: SessionUser): Promise<ProbationReviewWithNames[]> {
  const w = new WhereBuilder();
  w.add('r.status = ?', filter.status);
  const sc = scopeCondition(await getAccessScope(user, 'onboarding'), 'r.employee_id');
  if (sc.clause) w.raw(`(${sc.clause} OR r.reviewer_employee_id = ?)`, ...sc.params, user.employee_id ?? -1);
  return query<ProbationReviewWithNames>(`${SELECT_REVIEW} ${w.sql()} ORDER BY FIELD(r.status,'pending_manager','pending_hr','completed','cancelled'), r.probation_end_date LIMIT 200`, w.params);
}

export interface ProbationPermissions {
  canManagerReview: boolean;
  canDecide: boolean;
  canCancel: boolean;
}

export function reviewPermissions(review: ProbationReviewWithNames, user: SessionUser): ProbationPermissions {
  const isHr = can(user.role, 'onboarding', 'manage');
  const isReviewer = user.employee_id !== null && review.reviewer_employee_id === user.employee_id;
  return {
    canManagerReview: review.status === 'pending_manager' && (isReviewer || isHr) && review.employee_id !== user.employee_id,
    canDecide: (review.status === 'pending_hr' || review.status === 'pending_manager') && isHr,
    canCancel: isHr && (review.status === 'pending_manager' || review.status === 'pending_hr'),
  };
}

export async function getProbationReview(id: number, user: SessionUser): Promise<ProbationReviewWithNames> {
  const r = await queryOne<ProbationReviewWithNames>(`${SELECT_REVIEW} WHERE r.id = ?`, [id]);
  if (!r) throw new NotFoundError('Phiếu đánh giá thử việc');
  const scope = await getAccessScope(user, 'onboarding');
  const isReviewer = user.employee_id !== null && r.reviewer_employee_id === user.employee_id;
  const isSelfCompleted = user.employee_id === r.employee_id && r.status === 'completed';
  const allowed = scope.kind === 'self' ? isReviewer || isSelfCompleted : inScope(scope, r.employee_id) || isReviewer;
  if (!allowed) throw new ForbiddenError('Bạn không có quyền xem phiếu đánh giá này');
  return r;
}

async function hasOpenReview(employeeId: number): Promise<boolean> {
  const r = await queryOne<{ id: number }>(
    "SELECT id FROM probation_reviews WHERE employee_id = ? AND status IN ('pending_manager','pending_hr') LIMIT 1",
    [employeeId],
  );
  return !!r;
}

async function notifyReviewer(reviewerEmployeeId: number | null, reviewId: number, employeeName: string): Promise<void> {
  const msg = {
    title: `Đánh giá thử việc: ${employeeName}`,
    message: 'Vui lòng đánh giá kết quả thử việc của nhân viên',
    link: `/onboarding/probation/${reviewId}`,
    type: 'approval' as const,
  };
  if (reviewerEmployeeId) await notifyEmployee(reviewerEmployeeId, msg);
  else await notifyRoles(['hr'], msg);
}

export async function createProbationReview(input: CreateProbationReviewInput): Promise<number> {
  const emp = await queryOne<{ id: number; full_name: string; status: string; probation_end_date: string | null; manager_id: number | null }>(
    'SELECT id, full_name, status, probation_end_date, manager_id FROM employees WHERE id = ? AND deleted_at IS NULL',
    [input.employee_id],
  );
  if (!emp) throw new NotFoundError('Nhân viên');
  if (emp.status !== 'probation') throw new AppError('Nhân viên không ở trạng thái thử việc', 422, { employee_id: ['Nhân viên không ở trạng thái thử việc'] });
  if (await hasOpenReview(emp.id)) throw new ConflictError('Nhân viên đã có phiếu đánh giá thử việc đang xử lý');
  const reviewer = input.reviewer_employee_id ?? emp.manager_id;
  const id = await insertRow('probation_reviews', {
    employee_id: emp.id,
    reviewer_employee_id: reviewer,
    probation_end_date: emp.probation_end_date ?? todayString(),
    status: 'pending_manager',
  });
  await notifyReviewer(reviewer, id, emp.full_name);
  return id;
}

/**
 * Tu tao phieu danh gia cho nhan vien sap het thu viec (trong N ngay theo cau hinh).
 * Dung cho tac vu dinh ky hoac nut bam cua HR. Tra ve so phieu da tao.
 */
export async function ensureUpcomingProbationReviews(daysAhead?: number): Promise<number> {
  const days = daysAhead ?? (await getNumberSetting('onboarding.probation_review_days', 15));
  const due = await query<{ id: number }>(
    `SELECT e.id FROM employees e
     WHERE e.deleted_at IS NULL AND e.status = 'probation' AND e.probation_end_date IS NOT NULL
       AND e.probation_end_date <= DATE_ADD(CURDATE(), INTERVAL ? DAY)
       AND NOT EXISTS (SELECT 1 FROM probation_reviews r WHERE r.employee_id = e.id
                       AND (r.status IN ('pending_manager','pending_hr') OR (r.status = 'completed' AND r.probation_end_date = e.probation_end_date)))`,
    [days],
  );
  let created = 0;
  for (const e of due) {
    await createProbationReview({ employee_id: e.id, reviewer_employee_id: null });
    created++;
  }
  return created;
}

export async function submitManagerReview(id: number, input: ManagerProbationInput, user: SessionUser): Promise<void> {
  const review = await getProbationReview(id, user);
  if (!reviewPermissions(review, user).canManagerReview) throw new ForbiddenError('Bạn không thể đánh giá phiếu này');
  const scores: ProbationCriteriaScores = {};
  for (const c of PROBATION_CRITERIA) scores[c.key] = Number(input[`score_${c.key}`]);
  await execute(
    `UPDATE probation_reviews SET criteria_scores = ?, strengths = ?, improvements = ?, recommendation = ?, extend_until = ?,
       manager_submitted_at = NOW(), status = 'pending_hr' WHERE id = ?`,
    [JSON.stringify(scores), input.strengths, input.improvements, input.recommendation, input.extend_until, id],
  );
  await notifyRoles(['hr'], {
    title: `Chờ quyết định thử việc: ${review.employee_name}`,
    message: 'Quản lý đã gửi đánh giá thử việc',
    link: `/onboarding/probation/${id}`,
    type: 'approval',
  });
}

export interface DecisionResult {
  /** Goi y buoc tiep theo cho HR */
  next: 'create_contract' | 'offboarding' | null;
}

export async function decideProbation(id: number, input: ProbationDecisionInput, user: SessionUser): Promise<DecisionResult> {
  const review = await getProbationReview(id, user);
  if (!reviewPermissions(review, user).canDecide) throw new ForbiddenError('Bạn không có quyền quyết định phiếu này');
  const today = todayString();
  await transaction(async (conn) => {
    await execute(
      `UPDATE probation_reviews SET hr_decision = ?, hr_note = ?, extend_until = COALESCE(?, extend_until), decided_by = ?, decided_at = NOW(), status = 'completed'
       WHERE id = ?`,
      [input.hr_decision, input.hr_note, input.extend_until, user.id, id],
      conn,
    );
    if (input.hr_decision === 'pass') {
      await execute("UPDATE employees SET status = 'active' WHERE id = ? AND status = 'probation'", [review.employee_id], conn);
      await insertRow(
        'employee_job_histories',
        { employee_id: review.employee_id, change_type: 'other', effective_date: today, note: 'Kết thúc thử việc - đạt', created_by: user.id },
        conn,
      );
    } else if (input.hr_decision === 'extend') {
      await execute('UPDATE employees SET probation_end_date = ? WHERE id = ?', [input.extend_until, review.employee_id], conn);
      await insertRow(
        'employee_job_histories',
        { employee_id: review.employee_id, change_type: 'other', effective_date: today, note: `Gia hạn thử việc đến ${input.extend_until}`, created_by: user.id },
        conn,
      );
    } else {
      await execute(
        "UPDATE employees SET notes = CONCAT(COALESCE(notes, ''), ?) WHERE id = ?",
        [`\n[${today}] Không đạt thử việc${input.hr_note ? `: ${input.hr_note}` : ''}`, review.employee_id],
        conn,
      );
      await insertRow(
        'employee_job_histories',
        { employee_id: review.employee_id, change_type: 'other', effective_date: today, note: 'Kết thúc thử việc - không đạt', created_by: user.id },
        conn,
      );
    }
  });
  await notifyEmployee(review.employee_id, {
    title: `Kết quả thử việc: ${PROBATION_DECISION_LABELS[input.hr_decision]}`,
    message: input.hr_note ?? undefined,
    link: `/onboarding/probation/${id}`,
    type: input.hr_decision === 'fail' ? 'warning' : 'success',
  });
  return { next: input.hr_decision === 'pass' ? 'create_contract' : input.hr_decision === 'fail' ? 'offboarding' : null };
}

export async function cancelProbationReview(id: number, user: SessionUser): Promise<void> {
  const review = await getProbationReview(id, user);
  if (!reviewPermissions(review, user).canCancel) throw new ForbiddenError('Không thể hủy phiếu này');
  await execute("UPDATE probation_reviews SET status = 'cancelled' WHERE id = ?", [id]);
}

/** Diem trung binh tieu chi (1-5) */
export function averageScore(scores: ProbationCriteriaScores | null): number | null {
  if (!scores) return null;
  const vals = Object.values(scores).filter((v): v is number => typeof v === 'number' && v > 0);
  return vals.length ? Math.round((vals.reduce((s, v) => s + v, 0) / vals.length) * 10) / 10 : null;
}
