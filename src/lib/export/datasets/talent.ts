import 'server-only';
import { query, WhereBuilder } from '@/lib/db';
import { todayString } from '@/lib/format';
import { can } from '@/lib/permissions';
import { getHrReport } from '@/services/report.service';
import {
  CANDIDATE_SOURCE_LABELS,
  CANDIDATE_STAGE_LABELS,
  EMPLOYEE_STATUS_LABELS,
  ENROLLMENT_STATUS_LABELS,
  GENDER_LABELS,
  GOAL_STATUS_LABELS,
  INTERVIEW_RESULT_LABELS,
  INTERVIEW_TYPE_LABELS,
  JOB_POSTING_STATUS_LABELS,
  PERFORMANCE_RATING_LABELS,
  REVIEW_STATUS_LABELS,
} from '@/types';
import {
  applyScope,
  col,
  F_DEPARTMENT,
  F_FROM,
  F_MONTH,
  F_SEARCH,
  F_STATUS,
  F_TO,
  F_YEAR,
  labelOptions,
  mapLabels,
  MAX_EXPORT_ROWS,
  num,
  type DatasetRow,
  type ExportDataset,
} from '../dataset-types';

const jobPostings: ExportDataset = {
  key: 'job_postings',
  title: 'Tin tuyển dụng',
  group: 'Tuyển dụng & phát triển',
  description: 'Vị trí tuyển, số lượng, hạn nộp và số ứng viên',
  module: 'recruitment',
  columns: [
    col('code', 'Mã tin'),
    col('title', 'Vị trí'),
    col('department_name', 'Phòng ban'),
    col('quantity', 'Số lượng', 'number'),
    col('salary_min', 'Lương từ', 'money', false),
    col('salary_max', 'Lương đến', 'money', false),
    col('deadline', 'Hạn nộp', 'date'),
    col('status', 'Trạng thái'),
    col('candidate_count', 'Ứng viên', 'number'),
    col('hired_count', 'Đã tuyển', 'number'),
  ],
  filters: [F_SEARCH('Mã, vị trí'), F_STATUS(JOB_POSTING_STATUS_LABELS), F_DEPARTMENT],
  async fetch(f) {
    const w = new WhereBuilder();
    w.like(['j.code', 'j.title'], f.search);
    w.add('j.status = ?', f.status);
    w.add('j.department_id = ?', num(f.department_id));
    const rows = await query<DatasetRow>(
      `SELECT j.*, d.name AS department_name,
         (SELECT COUNT(*) FROM candidates c WHERE c.job_posting_id = j.id) AS candidate_count,
         (SELECT COUNT(*) FROM candidates c WHERE c.job_posting_id = j.id AND c.stage = 'hired') AS hired_count
       FROM job_postings j LEFT JOIN departments d ON d.id = j.department_id
       ${w.sql()} ORDER BY j.created_at DESC LIMIT ${MAX_EXPORT_ROWS}`,
      w.params,
    );
    return mapLabels(rows, { status: JOB_POSTING_STATUS_LABELS });
  },
};

const candidates: ExportDataset = {
  key: 'candidates',
  title: 'Ứng viên',
  group: 'Tuyển dụng & phát triển',
  description: 'Ứng viên theo tin tuyển dụng, nguồn và giai đoạn',
  module: 'recruitment',
  columns: [
    col('full_name', 'Họ tên'),
    col('email', 'Email'),
    col('phone', 'Điện thoại'),
    col('job_title', 'Vị trí ứng tuyển'),
    col('source', 'Nguồn'),
    col('stage', 'Giai đoạn'),
    col('rating', 'Đánh giá', 'number', false),
    col('expected_salary', 'Lương mong muốn', 'money', false),
    col('years_of_experience', 'Kinh nghiệm (năm)', 'decimal', false),
    col('applied_at', 'Ngày ứng tuyển', 'date'),
  ],
  filters: [
    F_SEARCH('Tên, email, SĐT'),
    { name: 'job_posting_id', label: 'Tin tuyển dụng', type: 'select', source: 'job_postings' },
    { name: 'stage', label: 'Giai đoạn', type: 'select', options: labelOptions(CANDIDATE_STAGE_LABELS) },
    { name: 'source', label: 'Nguồn', type: 'select', options: labelOptions(CANDIDATE_SOURCE_LABELS) },
    F_FROM,
    F_TO,
  ],
  async fetch(f) {
    const w = new WhereBuilder();
    w.like(['c.full_name', 'c.email', 'c.phone'], f.search);
    w.add('c.job_posting_id = ?', num(f.job_posting_id));
    w.add('c.stage = ?', f.stage);
    w.add('c.source = ?', f.source);
    w.add('c.applied_at >= ?', f.from);
    w.add('c.applied_at <= ?', f.to);
    const rows = await query<DatasetRow>(
      `SELECT c.*, j.title AS job_title FROM candidates c JOIN job_postings j ON j.id = c.job_posting_id
       ${w.sql()} ORDER BY c.applied_at DESC LIMIT ${MAX_EXPORT_ROWS}`,
      w.params,
    );
    return mapLabels(rows, { stage: CANDIDATE_STAGE_LABELS, source: CANDIDATE_SOURCE_LABELS });
  },
};

const interviews: ExportDataset = {
  key: 'interviews',
  title: 'Lịch phỏng vấn',
  group: 'Tuyển dụng & phát triển',
  description: 'Buổi phỏng vấn, người phỏng vấn và kết quả',
  module: 'recruitment',
  columns: [
    col('scheduled_at', 'Thời gian', 'datetime'),
    col('candidate_name', 'Ứng viên'),
    col('job_title', 'Vị trí'),
    col('round', 'Vòng', 'number'),
    col('interview_type', 'Hình thức'),
    col('location', 'Địa điểm', 'text', false),
    col('interviewer_name', 'Người phỏng vấn'),
    col('result', 'Kết quả'),
    col('score', 'Điểm', 'number'),
  ],
  filters: [F_SEARCH('Ứng viên'), { name: 'result', label: 'Kết quả', type: 'select', options: labelOptions(INTERVIEW_RESULT_LABELS) }, F_FROM, F_TO],
  async fetch(f, user) {
    const w = new WhereBuilder();
    // Nguoi khong quan ly tuyen dung chi xem buoi phong van duoc phan cong
    if (!can(user.role, 'recruitment', 'manage')) w.raw('i.interviewer_id = ?', user.employee_id ?? -1);
    w.like(['c.full_name'], f.search);
    w.add('i.result = ?', f.result);
    w.add('i.scheduled_at >= ?', f.from);
    w.add('i.scheduled_at < DATE_ADD(?, INTERVAL 1 DAY)', f.to);
    const rows = await query<DatasetRow>(
      `SELECT i.*, c.full_name AS candidate_name, j.title AS job_title, e.full_name AS interviewer_name
       FROM interviews i JOIN candidates c ON c.id = i.candidate_id JOIN job_postings j ON j.id = c.job_posting_id
       LEFT JOIN employees e ON e.id = i.interviewer_id
       ${w.sql()} ORDER BY i.scheduled_at DESC LIMIT ${MAX_EXPORT_ROWS}`,
      w.params,
    );
    return mapLabels(rows, { interview_type: INTERVIEW_TYPE_LABELS, result: INTERVIEW_RESULT_LABELS });
  },
};

const trainingEnrollments: ExportDataset = {
  key: 'training_enrollments',
  title: 'Học viên đào tạo',
  group: 'Tuyển dụng & phát triển',
  description: 'Học viên theo khóa học, kết quả và chi phí',
  module: 'training',
  columns: [
    col('course_code', 'Mã khóa'),
    col('course_title', 'Khóa học'),
    col('start_date', 'Bắt đầu', 'date'),
    col('employee_code', 'Mã NV'),
    col('employee_name', 'Học viên'),
    col('department_name', 'Phòng ban'),
    col('status', 'Trạng thái'),
    col('score', 'Điểm', 'decimal'),
    col('feedback_rating', 'Đánh giá khóa học', 'number', false),
    col('cost_per_person', 'Chi phí', 'money'),
  ],
  filters: [
    F_SEARCH('Học viên, khóa học'),
    { name: 'course_id', label: 'Khóa học', type: 'select', source: 'training_courses' },
    F_STATUS(ENROLLMENT_STATUS_LABELS),
    F_DEPARTMENT,
  ],
  async fetch(f, user) {
    const w = new WhereBuilder();
    await applyScope(w, user, 'training', 'en.employee_id');
    w.like(['e.full_name', 'e.employee_code', 'tc.title'], f.search);
    w.add('en.course_id = ?', num(f.course_id));
    w.add('en.status = ?', f.status);
    w.add('e.department_id = ?', num(f.department_id));
    const rows = await query<DatasetRow>(
      `SELECT en.*, tc.code AS course_code, tc.title AS course_title, tc.start_date, tc.cost_per_person,
              e.employee_code, e.full_name AS employee_name, d.name AS department_name
       FROM training_enrollments en JOIN training_courses tc ON tc.id = en.course_id JOIN employees e ON e.id = en.employee_id
       LEFT JOIN departments d ON d.id = e.department_id
       ${w.sql()} ORDER BY tc.start_date DESC, e.full_name LIMIT ${MAX_EXPORT_ROWS}`,
      w.params,
    );
    return mapLabels(rows, { status: ENROLLMENT_STATUS_LABELS });
  },
};

const performanceReviews: ExportDataset = {
  key: 'performance_reviews',
  title: 'Kết quả đánh giá hiệu suất',
  group: 'Tuyển dụng & phát triển',
  description: 'Điểm tự đánh giá, điểm quản lý, điểm cuối và xếp loại',
  module: 'performance',
  columns: [
    col('cycle_name', 'Kỳ đánh giá'),
    col('employee_code', 'Mã NV'),
    col('employee_name', 'Nhân viên'),
    col('department_name', 'Phòng ban'),
    col('reviewer_name', 'Người đánh giá'),
    col('self_score', 'Tự đánh giá', 'decimal'),
    col('manager_score', 'Quản lý đánh giá', 'decimal'),
    col('final_score', 'Điểm cuối', 'decimal'),
    col('rating', 'Xếp loại'),
    col('status', 'Trạng thái'),
  ],
  filters: [
    { name: 'review_cycle_id', label: 'Kỳ đánh giá', type: 'select', source: 'review_cycles' },
    F_DEPARTMENT,
    F_SEARCH('Tên, mã NV'),
    F_STATUS(REVIEW_STATUS_LABELS),
  ],
  async fetch(f, user) {
    const w = new WhereBuilder();
    await applyScope(w, user, 'performance', 'r.employee_id');
    w.add('r.review_cycle_id = ?', num(f.review_cycle_id));
    w.add('e.department_id = ?', num(f.department_id));
    w.like(['e.full_name', 'e.employee_code'], f.search);
    w.add('r.status = ?', f.status);
    const rows = await query<DatasetRow>(
      `SELECT r.*, rc.name AS cycle_name, e.employee_code, e.full_name AS employee_name, d.name AS department_name,
              rv.full_name AS reviewer_name
       FROM performance_reviews r JOIN review_cycles rc ON rc.id = r.review_cycle_id JOIN employees e ON e.id = r.employee_id
       LEFT JOIN departments d ON d.id = e.department_id LEFT JOIN employees rv ON rv.id = r.reviewer_id
       ${w.sql()} ORDER BY rc.start_date DESC, e.employee_code LIMIT ${MAX_EXPORT_ROWS}`,
      w.params,
    );
    return mapLabels(rows, { status: REVIEW_STATUS_LABELS, rating: PERFORMANCE_RATING_LABELS });
  },
};

const performanceGoals: ExportDataset = {
  key: 'performance_goals',
  title: 'Mục tiêu KPI',
  group: 'Tuyển dụng & phát triển',
  description: 'Mục tiêu theo kỳ: chỉ tiêu, thực hiện, trọng số, tiến độ',
  module: 'performance',
  columns: [
    col('cycle_name', 'Kỳ đánh giá'),
    col('employee_code', 'Mã NV'),
    col('employee_name', 'Nhân viên'),
    col('title', 'Mục tiêu'),
    col('unit', 'Đơn vị', 'text', false),
    col('target_value', 'Chỉ tiêu', 'decimal'),
    col('actual_value', 'Thực hiện', 'decimal'),
    col('weight', 'Trọng số (%)', 'decimal'),
    col('progress', 'Tiến độ (%)', 'percent'),
    col('status', 'Trạng thái'),
    col('due_date', 'Hạn', 'date', false),
  ],
  filters: [
    { name: 'review_cycle_id', label: 'Kỳ đánh giá', type: 'select', source: 'review_cycles' },
    F_SEARCH('Tên NV, mục tiêu'),
    F_STATUS(GOAL_STATUS_LABELS),
  ],
  async fetch(f, user) {
    const w = new WhereBuilder();
    await applyScope(w, user, 'performance', 'g.employee_id');
    w.add('g.review_cycle_id = ?', num(f.review_cycle_id));
    w.like(['e.full_name', 'g.title'], f.search);
    w.add('g.status = ?', f.status);
    const rows = await query<DatasetRow>(
      `SELECT g.*, rc.name AS cycle_name, e.employee_code, e.full_name AS employee_name
       FROM performance_goals g JOIN review_cycles rc ON rc.id = g.review_cycle_id JOIN employees e ON e.id = g.employee_id
       ${w.sql()} ORDER BY rc.start_date DESC, e.employee_code LIMIT ${MAX_EXPORT_ROWS}`,
      w.params,
    );
    return mapLabels(rows, { status: GOAL_STATUS_LABELS });
  },
};

/** Bao cao phan tich nhan su (so lieu cua bang dieu khien) duoi dang bang: nhom - chi tieu - gia tri */
const hrAnalytics: ExportDataset = {
  key: 'hr_analytics',
  title: 'Phân tích nhân sự',
  group: 'Tổng quan',
  description: 'Cơ cấu nhân sự, biến động, nghỉ phép, chi phí lương, chấm công theo phòng ban',
  module: 'reports',
  columns: [col('section', 'Nhóm chỉ tiêu'), col('label', 'Chỉ tiêu'), col('value', 'Giá trị', 'decimal'), col('value2', 'Giá trị 2', 'decimal')],
  filters: [F_YEAR, F_MONTH],
  async fetch(f) {
    const today = todayString();
    const year = num(f.year) ?? Number(today.slice(0, 4));
    const month = num(f.month) ?? Number(today.slice(5, 7));
    const r = await getHrReport(year, month);
    const rows: DatasetRow[] = [];
    const push = (section: string, label: string, value: number, value2: number | null = null): void => {
      rows.push({ section, label, value, value2 });
    };
    r.headcount_by_department.forEach((d) => push('Nhân sự theo phòng ban', d.label, d.value));
    r.gender_ratio.forEach((g) => push('Cơ cấu giới tính', GENDER_LABELS[g.label as keyof typeof GENDER_LABELS] ?? g.label, g.value));
    r.headcount_by_status.forEach((s) =>
      push('Theo trạng thái', EMPLOYEE_STATUS_LABELS[s.label as keyof typeof EMPLOYEE_STATUS_LABELS] ?? s.label, s.value),
    );
    r.age_groups.forEach((a) => push('Theo độ tuổi', a.label, a.value));
    r.seniority_groups.forEach((a) => push('Theo thâm niên', a.label, a.value));
    r.turnover.forEach((t) => push(`Biến động năm ${year} (tuyển mới / nghỉ việc)`, `Tháng ${t.month}`, t.hires, t.leavers));
    push('Tỷ lệ nghỉ việc (%)', `Năm ${year}`, r.turnover_rate);
    r.leave_by_type.forEach((l) => push(`Ngày nghỉ phép đã duyệt năm ${year}`, l.label, l.value));
    r.payroll_cost.forEach((p) => push(`Chi phí lương (thực lĩnh / chi phí công ty)`, `Kỳ ${p.code}`, Number(p.total_net), Number(p.total_employer_cost)));
    r.attendance_by_department.forEach((a) =>
      push(`Chấm công tháng ${month}/${year} (tổng công / lượt đi muộn)`, a.department_name, a.work_days, a.late_count),
    );
    push(`Đào tạo năm ${year} (chi phí / giờ)`, 'Tổng', r.training_cost, r.training_hours);
    return rows;
  },
};

export const TALENT_DATASETS: ExportDataset[] = [
  jobPostings,
  candidates,
  interviews,
  trainingEnrollments,
  performanceReviews,
  performanceGoals,
  hrAnalytics,
];
