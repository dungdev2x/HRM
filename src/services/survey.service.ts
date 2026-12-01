import 'server-only';
import { execute, insertRow, query, queryOne, transaction } from '@/lib/db';
import { AppError, ConflictError, ForbiddenError, NotFoundError } from '@/lib/errors';
import { todayString } from '@/lib/format';
import { notifyUser } from '@/lib/notify';
import { can } from '@/lib/permissions';
import type { SessionUser } from '@/types';
import type {
  EnpsBreakdown,
  EnpsTrendPoint,
  QuestionResult,
  SurveyDetail,
  SurveyQuestion,
  SurveyResults,
  SurveyStatus,
  SurveyWithStats,
} from '@/types/engagement';
import type { SurveyInput, SurveyResponseInput } from '@/validations/engagement';

/** Nhom it hon so phan hoi nay khong duoc hien ket qua rieng (bao ve an danh) */
export const ANONYMITY_THRESHOLD = 5;

const ACTIVE_EMP = "e.deleted_at IS NULL AND e.status NOT IN ('resigned','terminated')";

export function canManageSurveys(user: SessionUser): boolean {
  return can(user.role, 'engagement', 'manage');
}

const SELECT_SURVEY = `
  SELECT s.*, d.name AS target_department_name,
    (SELECT COUNT(*) FROM survey_questions q WHERE q.survey_id = s.id) AS question_count,
    (SELECT COUNT(*) FROM survey_participation sp WHERE sp.survey_id = s.id) AS response_count,
    (SELECT COUNT(*) FROM users u JOIN employees e ON e.id = u.employee_id
      WHERE u.is_active = 1 AND ${ACTIVE_EMP} AND (s.target_department_id IS NULL OR e.department_id = s.target_department_id)) AS target_count,
    EXISTS(SELECT 1 FROM survey_participation sp2 WHERE sp2.survey_id = s.id AND sp2.user_id = ?) AS answered
  FROM surveys s
  LEFT JOIN departments d ON d.id = s.target_department_id`;

function normalize(row: SurveyWithStats): SurveyWithStats {
  return {
    ...row,
    question_count: Number(row.question_count),
    response_count: Number(row.response_count),
    target_count: Number(row.target_count),
    answered: Boolean(Number(row.answered)),
  };
}

async function userDepartmentId(user: SessionUser): Promise<number | null> {
  if (!user.employee_id) return null;
  const row = await queryOne<{ department_id: number | null }>('SELECT department_id FROM employees WHERE id = ?', [user.employee_id]);
  return row?.department_id ?? null;
}

/** HR: tat ca khao sat. Nhan vien: khao sat dang mo / da dong ma minh thuoc pham vi */
export async function listSurveys(user: SessionUser): Promise<SurveyWithStats[]> {
  if (canManageSurveys(user)) {
    const rows = await query<SurveyWithStats>(`${SELECT_SURVEY} ORDER BY FIELD(s.status,'open','draft','closed'), s.created_at DESC`, [user.id]);
    return rows.map(normalize);
  }
  const dept = await userDepartmentId(user);
  const rows = await query<SurveyWithStats>(
    `${SELECT_SURVEY} WHERE s.status IN ('open','closed') AND (s.target_department_id IS NULL OR s.target_department_id = ?)
     ORDER BY FIELD(s.status,'open','closed'), s.created_at DESC`,
    [user.id, dept ?? -1],
  );
  return rows.map(normalize);
}

async function getQuestions(surveyId: number): Promise<SurveyQuestion[]> {
  return query<SurveyQuestion>('SELECT * FROM survey_questions WHERE survey_id = ? ORDER BY sort_order, id', [surveyId]);
}

export async function getSurvey(id: number, user: SessionUser): Promise<SurveyDetail> {
  const row = await queryOne<SurveyWithStats>(`${SELECT_SURVEY} WHERE s.id = ?`, [user.id, id]);
  if (!row) throw new NotFoundError('Khảo sát');
  const survey = normalize(row);
  if (!canManageSurveys(user)) {
    const dept = await userDepartmentId(user);
    const inTarget = survey.target_department_id === null || survey.target_department_id === dept;
    if (survey.status === 'draft' || !inTarget) throw new NotFoundError('Khảo sát');
  }
  return { ...survey, questions: await getQuestions(id) };
}

async function writeQuestions(surveyId: number, input: SurveyInput, conn: Parameters<typeof execute>[2]): Promise<void> {
  await execute('DELETE FROM survey_questions WHERE survey_id = ?', [surveyId], conn);
  for (const [i, q] of input.questions.entries()) {
    await insertRow(
      'survey_questions',
      {
        survey_id: surveyId,
        question_type: q.question_type,
        text: q.text,
        options: q.options ? JSON.stringify(q.options) : null,
        required: q.required,
        sort_order: i,
      },
      conn,
    );
  }
}

export async function createSurvey(input: SurveyInput, user: SessionUser): Promise<number> {
  return transaction(async (conn) => {
    const { questions: _q, ...rest } = input;
    void _q;
    const id = await insertRow('surveys', { ...rest, status: 'draft', created_by: user.id }, conn);
    await writeQuestions(id, input, conn);
    return id;
  });
}

export async function updateSurvey(id: number, input: SurveyInput, user: SessionUser): Promise<void> {
  const survey = await getSurvey(id, user);
  if (survey.response_count > 0) throw new ConflictError('Khảo sát đã có người trả lời, không thể sửa câu hỏi');
  await transaction(async (conn) => {
    const { questions: _q, ...rest } = input;
    void _q;
    await execute(
      `UPDATE surveys SET title = ?, description = ?, survey_type = ?, is_anonymous = ?, start_date = ?, end_date = ?, target_department_id = ?
       WHERE id = ?`,
      [rest.title, rest.description, rest.survey_type, rest.is_anonymous, rest.start_date, rest.end_date, rest.target_department_id, id],
      conn,
    );
    await writeQuestions(id, input, conn);
  });
}

export async function deleteSurvey(id: number, user: SessionUser): Promise<void> {
  const survey = await getSurvey(id, user);
  if (survey.response_count > 0) throw new ConflictError('Khảo sát đã có người trả lời, chỉ có thể đóng chứ không xóa');
  await execute('DELETE FROM surveys WHERE id = ?', [id]);
}

/** Doi trang thai; khi mo khao sat thi thong bao cho nhan vien thuoc pham vi */
export async function setSurveyStatus(id: number, status: SurveyStatus, user: SessionUser): Promise<void> {
  const survey = await getSurvey(id, user);
  if (status === 'open' && survey.questions.length === 0) throw new AppError('Khảo sát chưa có câu hỏi', 422);
  if (status === 'draft' && survey.response_count > 0) throw new ConflictError('Khảo sát đã có phản hồi, không thể chuyển về nháp');
  await execute('UPDATE surveys SET status = ?, start_date = COALESCE(start_date, ?) WHERE id = ?', [
    status,
    status === 'open' ? todayString() : null,
    id,
  ]);
  if (status === 'open' && survey.status !== 'open') {
    const users = await query<{ id: number }>(
      `SELECT u.id FROM users u JOIN employees e ON e.id = u.employee_id
       WHERE u.is_active = 1 AND ${ACTIVE_EMP} AND (? IS NULL OR e.department_id = ?)`,
      [survey.target_department_id, survey.target_department_id],
    );
    for (const u of users) {
      await notifyUser(u.id, {
        title: `Mời tham gia khảo sát: ${survey.title}`,
        message: survey.is_anonymous ? 'Khảo sát ẩn danh — câu trả lời không gắn với tên bạn.' : undefined,
        link: `/engagement/surveys/${id}`,
        type: 'info',
      });
    }
  }
}

function isAnswered(a: SurveyResponseInput['answers'][number] | undefined): boolean {
  if (!a) return false;
  return (
    (a.value_number !== null && a.value_number !== undefined) ||
    (!!a.value_text && a.value_text.trim() !== '') ||
    (!!a.value_options && a.value_options.length > 0)
  );
}

/** Nhan vien tra loi khao sat (moi nguoi 1 lan) */
export async function submitSurveyResponse(id: number, user: SessionUser, input: SurveyResponseInput): Promise<void> {
  const survey = await getSurvey(id, user);
  if (survey.status !== 'open') throw new ConflictError('Khảo sát không còn nhận câu trả lời');
  const today = todayString();
  if (survey.start_date && today < survey.start_date) throw new ConflictError('Khảo sát chưa bắt đầu');
  if (survey.end_date && today > survey.end_date) throw new ConflictError('Khảo sát đã hết hạn');
  if (survey.answered) throw new ConflictError('Bạn đã trả lời khảo sát này');

  const byQuestion = new Map(input.answers.map((a) => [a.question_id, a]));
  const errors: Record<string, string[]> = {};
  for (const q of survey.questions) {
    const a = byQuestion.get(q.id);
    if (!isAnswered(a)) {
      if (q.required) errors[`q${q.id}`] = ['Vui lòng trả lời câu hỏi này'];
      continue;
    }
    const n = a?.value_number;
    if (q.question_type === 'enps' && (n === null || n === undefined || !Number.isInteger(n) || n < 0 || n > 10)) errors[`q${q.id}`] = ['Chọn điểm từ 0 đến 10'];
    if (q.question_type === 'rating_5' && (n === null || n === undefined || !Number.isInteger(n) || n < 1 || n > 5)) errors[`q${q.id}`] = ['Chọn từ 1 đến 5 sao'];
    if (q.question_type === 'single_choice' || q.question_type === 'multi_choice') {
      const opts = a?.value_options ?? [];
      if (!opts.every((o) => q.options?.includes(o))) errors[`q${q.id}`] = ['Lựa chọn không hợp lệ'];
      if (q.question_type === 'single_choice' && opts.length !== 1) errors[`q${q.id}`] = ['Chọn đúng một phương án'];
    }
  }
  if (Object.keys(errors).length) throw new AppError('Vui lòng hoàn thành các câu hỏi bắt buộc', 422, errors);

  const dept = await userDepartmentId(user);
  await transaction(async (conn) => {
    // Khoa chinh (survey_id, user_id) chan tra loi 2 lan ke ca khi gui dong thoi
    await execute('INSERT INTO survey_participation (survey_id, user_id) VALUES (?, ?)', [id, user.id], conn);
    const responseId = await insertRow(
      'survey_responses',
      { survey_id: id, respondent_user_id: survey.is_anonymous ? null : user.id, department_id: dept },
      conn,
    );
    for (const q of survey.questions) {
      const a = byQuestion.get(q.id);
      if (!isAnswered(a)) continue;
      await insertRow(
        'survey_answers',
        {
          response_id: responseId,
          question_id: q.id,
          value_number: a?.value_number ?? null,
          value_text: a?.value_text?.trim() || null,
          value_options: a?.value_options?.length ? JSON.stringify(a.value_options) : null,
        },
        conn,
      );
    }
  });
}

/** Phan loai eNPS: 9-10 promoter, 7-8 passive, 0-6 detractor */
export function computeEnps(scores: number[]): EnpsBreakdown {
  const promoters = scores.filter((s) => s >= 9).length;
  const detractors = scores.filter((s) => s <= 6).length;
  const total = scores.length;
  return {
    promoters,
    passives: total - promoters - detractors,
    detractors,
    total,
    score: total ? Math.round(((promoters - detractors) / total) * 100) : 0,
  };
}

interface AnswerRow {
  question_id: number;
  value_number: number | null;
  value_text: string | null;
  value_options: string[] | null;
  department_name: string | null;
}

/** Tong hop ket qua khao sat (chi HR) */
export async function getSurveyResults(id: number, user: SessionUser): Promise<SurveyResults> {
  if (!canManageSurveys(user)) throw new ForbiddenError();
  const survey = await getSurvey(id, user);
  const answers = await query<AnswerRow>(
    `SELECT a.question_id, a.value_number, a.value_text, a.value_options, d.name AS department_name
     FROM survey_answers a
     JOIN survey_responses r ON r.id = a.response_id
     LEFT JOIN departments d ON d.id = r.department_id
     WHERE r.survey_id = ?`,
    [id],
  );
  const questions: QuestionResult[] = survey.questions.map((q) => {
    const list = answers.filter((a) => a.question_id === q.id);
    const nums = list.map((a) => a.value_number).filter((v): v is number => v !== null).map(Number);
    let distribution: { label: string; value: number }[] = [];
    if (q.question_type === 'enps') distribution = Array.from({ length: 11 }, (_, i) => ({ label: String(i), value: nums.filter((n) => n === i).length }));
    if (q.question_type === 'rating_5') distribution = [1, 2, 3, 4, 5].map((i) => ({ label: `${i} sao`, value: nums.filter((n) => n === i).length }));
    if (q.question_type === 'single_choice' || q.question_type === 'multi_choice') {
      distribution = (q.options ?? []).map((o) => ({ label: o, value: list.filter((a) => a.value_options?.includes(o)).length }));
    }
    return {
      question: q,
      answer_count: list.length,
      average: nums.length ? Math.round((nums.reduce((s, n) => s + n, 0) / nums.length) * 100) / 100 : null,
      distribution,
      enps: q.question_type === 'enps' ? computeEnps(nums) : null,
      texts: q.question_type === 'text' ? list.map((a) => a.value_text ?? '').filter(Boolean) : [],
    };
  });

  // eNPS theo phong ban: chi hien phong ban co du nguong an danh
  const enpsQ = survey.questions.find((q) => q.question_type === 'enps');
  const byDept = new Map<string, number[]>();
  if (enpsQ) {
    for (const a of answers.filter((x) => x.question_id === enpsQ.id && x.value_number !== null)) {
      const key = a.department_name ?? 'Chưa phân phòng';
      byDept.set(key, [...(byDept.get(key) ?? []), Number(a.value_number)]);
    }
  }
  const enps_by_department = [...byDept.entries()]
    .filter(([, scores]) => scores.length >= ANONYMITY_THRESHOLD)
    .map(([department_name, scores]) => ({ department_name, score: computeEnps(scores).score, responses: scores.length }))
    .sort((a, b) => b.score - a.score);

  return { survey, response_count: survey.response_count, questions, enps_by_department, anonymity_threshold: ANONYMITY_THRESHOLD };
}

/** Diem eNPS qua cac khao sat (theo ngay bat dau) */
export async function getEnpsTrend(): Promise<EnpsTrendPoint[]> {
  const rows = await query<{ survey_id: number; title: string; date: string; value_number: number }>(
    `SELECT s.id AS survey_id, s.title, COALESCE(s.start_date, DATE(s.created_at)) AS date, a.value_number
     FROM surveys s
     JOIN survey_questions q ON q.survey_id = s.id AND q.question_type = 'enps'
     JOIN survey_answers a ON a.question_id = q.id
     WHERE s.status IN ('open','closed') AND a.value_number IS NOT NULL
     ORDER BY date, s.id`,
  );
  const map = new Map<number, { title: string; date: string; scores: number[] }>();
  for (const r of rows) {
    const cur = map.get(r.survey_id) ?? { title: r.title, date: r.date, scores: [] };
    cur.scores.push(Number(r.value_number));
    map.set(r.survey_id, cur);
  }
  return [...map.entries()].map(([survey_id, v]) => ({
    survey_id,
    title: v.title,
    date: v.date,
    score: computeEnps(v.scores).score,
    responses: v.scores.length,
  }));
}
