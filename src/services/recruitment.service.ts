import 'server-only';
import { generateMonthlyCode, generateSequentialCode } from '@/lib/codes';
import {
  deleteRow,
  insertRow,
  paginate,
  query,
  queryOne,
  transaction,
  updateRow,
  WhereBuilder,
} from '@/lib/db';
import { AppError, ConflictError, NotFoundError } from '@/lib/errors';
import { notifyEmployee } from '@/lib/notify';
import type {
  CandidateStage,
  CandidateWithJob,
  InterviewWithNames,
  JobPostingWithStats,
  Paginated,
  SelectOption,
  SessionUser,
} from '@/types';
import type {
  CandidateInput,
  HireCandidateInput,
  InterviewInput,
  InterviewResultInput,
  JobPostingInput,
} from '@/validations/recruitment';
import { startOnboardingSafe } from './onboarding.service';

/* ============================ TIN TUYEN DUNG ============================ */

const SELECT_JOB = `
  SELECT j.*, d.name AS department_name, p.name AS position_name,
    (SELECT COUNT(*) FROM candidates c WHERE c.job_posting_id = j.id) AS candidate_count,
    (SELECT COUNT(*) FROM candidates c WHERE c.job_posting_id = j.id AND c.stage = 'hired') AS hired_count
  FROM job_postings j
  LEFT JOIN departments d ON d.id = j.department_id
  LEFT JOIN positions p ON p.id = j.position_id`;

export interface JobPostingFilter {
  search?: string;
  status?: string;
  department_id?: string;
}

export async function listJobPostings(filter: JobPostingFilter = {}): Promise<JobPostingWithStats[]> {
  const w = new WhereBuilder();
  w.like(['j.code', 'j.title'], filter.search);
  w.add('j.status = ?', filter.status);
  w.add('j.department_id = ?', filter.department_id ? Number(filter.department_id) : undefined);
  return query<JobPostingWithStats>(
    `${SELECT_JOB} ${w.sql()} ORDER BY FIELD(j.status, 'open', 'draft', 'closed', 'cancelled'), j.created_at DESC`,
    w.params,
  );
}

/** Lua chon tin tuyen dung cho dropdown (uu tien tin dang mo) */
export async function jobPostingOptions(openOnly = false): Promise<SelectOption[]> {
  const rows = await query<{ id: number; code: string; title: string; status: string }>(
    `SELECT id, code, title, status FROM job_postings ${openOnly ? "WHERE status = 'open'" : ''}
     ORDER BY FIELD(status, 'open', 'draft', 'closed', 'cancelled'), created_at DESC`,
  );
  return rows.map((r) => ({ value: r.id, label: `${r.title} (${r.code})` }));
}

/** Lua chon ung vien dang trong quy trinh (chua tuyen / chua loai) */
export async function activeCandidateOptions(): Promise<SelectOption[]> {
  const rows = await query<{ id: number; full_name: string; job_title: string }>(
    `SELECT c.id, c.full_name, j.title AS job_title FROM candidates c JOIN job_postings j ON j.id = c.job_posting_id
     WHERE c.stage NOT IN ('hired', 'rejected') ORDER BY c.full_name`,
  );
  return rows.map((r) => ({ value: r.id, label: `${r.full_name} - ${r.job_title}` }));
}

export async function getJobPosting(id: number): Promise<JobPostingWithStats> {
  const row = await queryOne<JobPostingWithStats>(`${SELECT_JOB} WHERE j.id = ?`, [id]);
  if (!row) throw new NotFoundError('Tin tuyển dụng');
  return row;
}

export async function createJobPosting(input: JobPostingInput, user: SessionUser): Promise<number> {
  const code = await generateMonthlyCode('TD', 'job_postings', 'code');
  return insertRow('job_postings', { ...input, code, created_by: user.id });
}

export async function updateJobPosting(id: number, input: JobPostingInput): Promise<void> {
  await getJobPosting(id);
  await updateRow('job_postings', id, { ...input });
}

export async function deleteJobPosting(id: number): Promise<void> {
  const job = await getJobPosting(id);
  if (job.hired_count > 0) throw new ConflictError('Tin tuyển dụng đã có ứng viên được tuyển, không thể xóa');
  await deleteRow('job_postings', id);
}

/* ============================ UNG VIEN ============================ */

const SELECT_CANDIDATE = `
  SELECT c.*, j.title AS job_title, j.code AS job_code, r.full_name AS referrer_name,
    (SELECT COUNT(*) FROM interviews i WHERE i.candidate_id = c.id) AS interview_count
  FROM candidates c
  JOIN job_postings j ON j.id = c.job_posting_id
  LEFT JOIN employees r ON r.id = c.referrer_employee_id`;

export interface CandidateFilter {
  search?: string;
  job_posting_id?: string;
  stage?: string;
  source?: string;
  page?: number;
  pageSize?: number;
}

export async function listCandidates(filter: CandidateFilter = {}): Promise<Paginated<CandidateWithJob>> {
  const w = new WhereBuilder();
  w.like(['c.full_name', 'c.email', 'c.phone'], filter.search);
  w.add('c.job_posting_id = ?', filter.job_posting_id ? Number(filter.job_posting_id) : undefined);
  w.add('c.stage = ?', filter.stage);
  w.add('c.source = ?', filter.source);
  return paginate<CandidateWithJob>(
    `${SELECT_CANDIDATE} ${w.sql()} ORDER BY c.applied_at DESC, c.id DESC`,
    `SELECT COUNT(*) FROM candidates c ${w.sql()}`,
    w.params,
    filter.page ?? 1,
    filter.pageSize ?? 20,
  );
}

export async function listCandidatesByJob(jobId: number): Promise<CandidateWithJob[]> {
  return query<CandidateWithJob>(`${SELECT_CANDIDATE} WHERE c.job_posting_id = ? ORDER BY c.rating DESC, c.applied_at`, [jobId]);
}

export async function getCandidate(id: number): Promise<CandidateWithJob> {
  const row = await queryOne<CandidateWithJob>(`${SELECT_CANDIDATE} WHERE c.id = ?`, [id]);
  if (!row) throw new NotFoundError('Ứng viên');
  return row;
}

export async function createCandidate(input: CandidateInput): Promise<number> {
  await getJobPosting(input.job_posting_id);
  return insertRow('candidates', { ...input });
}

export async function updateCandidate(id: number, input: CandidateInput): Promise<void> {
  const current = await getCandidate(id);
  if (current.stage === 'hired' && input.stage !== 'hired') {
    throw new AppError('Ứng viên đã được tuyển, không thể đổi giai đoạn', 422, { stage: ['Ứng viên đã được tuyển'] });
  }
  if (input.stage === 'hired' && current.stage !== 'hired') {
    throw new AppError('Vui lòng dùng chức năng "Tuyển dụng" để chuyển ứng viên thành nhân viên', 422, {
      stage: ['Dùng chức năng Tuyển dụng'],
    });
  }
  await updateRow('candidates', id, { ...input });
}

export async function changeCandidateStage(id: number, stage: CandidateStage): Promise<void> {
  const current = await getCandidate(id);
  if (current.stage === 'hired') throw new ConflictError('Ứng viên đã được tuyển, không thể đổi giai đoạn');
  if (stage === 'hired') throw new AppError('Vui lòng dùng chức năng "Tuyển dụng" để chuyển ứng viên thành nhân viên', 422);
  await updateRow('candidates', id, { stage });
}

export async function deleteCandidate(id: number): Promise<void> {
  const current = await getCandidate(id);
  if (current.stage === 'hired') throw new ConflictError('Ứng viên đã được tuyển, không thể xóa');
  await deleteRow('candidates', id);
}

function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Tuyen ung vien: tao ho so nhan vien (thu viec), ghi qua trinh cong tac, cap nhat ung vien.
 * @returns id nhan vien moi
 */
export async function hireCandidate(id: number, input: HireCandidateInput, user: SessionUser): Promise<number> {
  const candidate = await getCandidate(id);
  if (candidate.stage === 'hired') throw new ConflictError('Ứng viên đã được tuyển trước đó');
  const job = await getJobPosting(candidate.job_posting_id);
  const departmentId = input.department_id ?? job.department_id;
  const positionId = input.position_id ?? job.position_id;

  const newEmployeeId = await transaction(async (conn) => {
    const employeeCode = await generateSequentialCode('NV', 'employees', 'employee_code', 4, conn);
    const employeeId = await insertRow(
      'employees',
      {
        employee_code: employeeCode,
        full_name: candidate.full_name,
        gender: candidate.gender ?? 'other',
        date_of_birth: candidate.date_of_birth,
        email: candidate.email,
        personal_email: candidate.email,
        phone: candidate.phone,
        department_id: departmentId,
        position_id: positionId,
        employment_type: job.employment_type,
        status: 'probation',
        hire_date: input.hire_date,
        probation_end_date: input.probation_days > 0 ? addDays(input.hire_date, input.probation_days) : null,
        base_salary: input.base_salary,
        notes: `Tuyển dụng từ tin ${job.code} - ${job.title}`,
      },
      conn,
    );
    await insertRow(
      'employee_job_histories',
      {
        employee_id: employeeId,
        change_type: 'hire',
        effective_date: input.hire_date,
        to_department_id: departmentId,
        to_position_id: positionId,
        new_salary: input.base_salary,
        note: `Tuyển dụng qua tin ${job.code}`,
        created_by: user.id,
      },
      conn,
    );
    await updateRow('candidates', id, { stage: 'hired', hired_employee_id: employeeId }, conn);

    // Tu dong dong tin khi da tuyen du so luong
    const hired = job.hired_count + 1;
    if (job.status === 'open' && hired >= job.quantity) {
      await updateRow('job_postings', job.id, { status: 'closed' }, conn);
    }
    return employeeId;
  });
  // Hook: tu tao checklist tiep nhan nhan vien moi (khong nem loi)
  await startOnboardingSafe(newEmployeeId, input.hire_date, user.id);
  return newEmployeeId;
}

/* ============================ PHONG VAN ============================ */

const SELECT_INTERVIEW = `
  SELECT i.*, c.full_name AS candidate_name, j.title AS job_title, e.full_name AS interviewer_name
  FROM interviews i
  JOIN candidates c ON c.id = i.candidate_id
  JOIN job_postings j ON j.id = c.job_posting_id
  LEFT JOIN employees e ON e.id = i.interviewer_id`;

export interface InterviewFilter {
  from?: string;
  to?: string;
  result?: string;
  interviewer_id?: number;
  candidate_id?: number;
  page?: number;
  pageSize?: number;
}

export async function listInterviews(filter: InterviewFilter = {}): Promise<Paginated<InterviewWithNames>> {
  const w = new WhereBuilder();
  w.add('DATE(i.scheduled_at) >= ?', filter.from);
  w.add('DATE(i.scheduled_at) <= ?', filter.to);
  w.add('i.result = ?', filter.result);
  w.add('i.interviewer_id = ?', filter.interviewer_id);
  w.add('i.candidate_id = ?', filter.candidate_id);
  return paginate<InterviewWithNames>(
    `${SELECT_INTERVIEW} ${w.sql()} ORDER BY i.scheduled_at ASC`,
    `SELECT COUNT(*) FROM interviews i ${w.sql()}`,
    w.params,
    filter.page ?? 1,
    filter.pageSize ?? 20,
  );
}

export async function listInterviewsByCandidate(candidateId: number): Promise<InterviewWithNames[]> {
  return query<InterviewWithNames>(`${SELECT_INTERVIEW} WHERE i.candidate_id = ? ORDER BY i.round, i.scheduled_at`, [candidateId]);
}

export async function getInterview(id: number): Promise<InterviewWithNames> {
  const row = await queryOne<InterviewWithNames>(`${SELECT_INTERVIEW} WHERE i.id = ?`, [id]);
  if (!row) throw new NotFoundError('Lịch phỏng vấn');
  return row;
}

async function notifyInterviewer(interviewId: number): Promise<void> {
  const iv = await getInterview(interviewId);
  if (!iv.interviewer_id) return;
  await notifyEmployee(iv.interviewer_id, {
    title: 'Bạn được phân công phỏng vấn',
    message: `Ứng viên ${iv.candidate_name} (${iv.job_title}) - vòng ${iv.round} lúc ${iv.scheduled_at.slice(0, 16)}`,
    link: `/recruitment/candidates/${iv.candidate_id}`,
    type: 'info',
  });
}

export async function createInterview(input: InterviewInput): Promise<number> {
  const candidate = await getCandidate(input.candidate_id);
  if (candidate.stage === 'hired' || candidate.stage === 'rejected') {
    throw new ConflictError('Không thể đặt lịch phỏng vấn cho ứng viên đã tuyển hoặc đã loại');
  }
  const id = await insertRow('interviews', { ...input });
  if (candidate.stage === 'applied' || candidate.stage === 'screening') {
    await updateRow('candidates', candidate.id, { stage: 'interview' });
  }
  await notifyInterviewer(id);
  return id;
}

export async function updateInterview(id: number, input: InterviewInput): Promise<void> {
  const current = await getInterview(id);
  await updateRow('interviews', id, { ...input, candidate_id: current.candidate_id });
  if (input.interviewer_id && input.interviewer_id !== current.interviewer_id) await notifyInterviewer(id);
}

export async function recordInterviewResult(id: number, input: InterviewResultInput): Promise<void> {
  await getInterview(id);
  await updateRow('interviews', id, { ...input });
}

export async function deleteInterview(id: number): Promise<void> {
  await getInterview(id);
  await deleteRow('interviews', id);
}

/** Thong ke tong quan tuyen dung */
export interface RecruitmentStats {
  open_jobs: number;
  total_candidates: number;
  stage_counts: Record<CandidateStage, number>;
  upcoming_interviews: number;
}

export async function getRecruitmentStats(): Promise<RecruitmentStats> {
  const [jobs, stages, upcoming] = await Promise.all([
    queryOne<{ open_jobs: number }>("SELECT COUNT(*) AS open_jobs FROM job_postings WHERE status = 'open'"),
    query<{ stage: CandidateStage; total: number }>('SELECT stage, COUNT(*) AS total FROM candidates GROUP BY stage'),
    queryOne<{ total: number }>("SELECT COUNT(*) AS total FROM interviews WHERE scheduled_at >= NOW() AND result = 'pending'"),
  ]);
  const stageCounts: Record<CandidateStage, number> = {
    applied: 0,
    screening: 0,
    interview: 0,
    offer: 0,
    hired: 0,
    rejected: 0,
  };
  let total = 0;
  for (const s of stages) {
    stageCounts[s.stage] = Number(s.total);
    total += Number(s.total);
  }
  return {
    open_jobs: Number(jobs?.open_jobs ?? 0),
    total_candidates: total,
    stage_counts: stageCounts,
    upcoming_interviews: Number(upcoming?.total ?? 0),
  };
}
