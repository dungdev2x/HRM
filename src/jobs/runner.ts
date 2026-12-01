import 'server-only';
import type { RowDataPacket } from 'mysql2/promise';
import { execute, getPool, insertRow, query, queryOne } from '@/lib/db';
import { toDateTimeString } from '@/lib/format';
import { getSetting } from '@/services/settings.service';
import type { JobOverview, JobRunRecord, JobRunWithUser, JobTrigger } from '@/types/security';
import { registerBuiltinJobs } from './definitions';
import { getJob, listJobs } from './registry';
import { isDue, needsBaseline, parseVnDateTime } from './schedule';
import type { JobDefinition } from './types';

export interface RunOutcome {
  key: string;
  status: 'success' | 'failed' | 'skipped';
  message: string;
}

function ensureRegistered(): void {
  registerBuiltinJobs();
}

/**
 * Chay 1 tac vu voi khoa MySQL GET_LOCK (chi 1 tien trinh chay 1 tac vu tai 1 thoi diem).
 * Ghi lich su vao scheduled_job_runs.
 */
export async function runJob(def: JobDefinition, trigger: Exclude<JobTrigger, 'baseline'>, userId: number | null = null): Promise<RunOutcome> {
  const conn = await getPool().getConnection();
  const lockName = `hrm_job_${def.key}`.slice(0, 64);
  try {
    const [rows] = await conn.query<RowDataPacket[]>('SELECT GET_LOCK(?, 0) AS got', [lockName]);
    if (Number(rows[0]?.got) !== 1) {
      return { key: def.key, status: 'skipped', message: 'Tác vụ đang chạy ở tiến trình khác' };
    }
    const runId = await insertRow('scheduled_job_runs', {
      job_key: def.key,
      trigger_type: trigger,
      triggered_by: userId,
      status: 'running',
      started_at: toDateTimeString(new Date()),
    });
    try {
      const result = await def.run();
      await execute(
        "UPDATE scheduled_job_runs SET status = 'success', items_processed = ?, message = ?, finished_at = ? WHERE id = ?",
        [result.processed, result.message.slice(0, 1000), toDateTimeString(new Date()), runId],
      );
      return { key: def.key, status: 'success', message: result.message };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await execute("UPDATE scheduled_job_runs SET status = 'failed', message = ?, finished_at = ? WHERE id = ?", [
        message.slice(0, 1000),
        toDateTimeString(new Date()),
        runId,
      ]);
      console.error(`[JOB] ${def.key} lỗi`, err);
      return { key: def.key, status: 'failed', message };
    }
  } finally {
    await conn.query('SELECT RELEASE_LOCK(?)', [lockName]).catch(() => undefined);
    conn.release();
  }
}

/** Chay tay 1 tac vu theo khoa */
export async function runJobByKey(key: string, userId: number): Promise<RunOutcome> {
  ensureRegistered();
  const def = getJob(key);
  if (!def) return { key, status: 'failed', message: 'Không tìm thấy tác vụ' };
  return runJob(def, 'manual', userId);
}

async function lastRunAt(key: string): Promise<Date | null> {
  const row = await queryOne<{ started_at: string }>(
    'SELECT started_at FROM scheduled_job_runs WHERE job_key = ? ORDER BY started_at DESC, id DESC LIMIT 1',
    [key],
  );
  return row ? parseVnDateTime(row.started_at) : null;
}

/** Bo lap lich da bat chua (cau hinh jobs.enabled + bien moi truong JOBS_DISABLED) */
export async function schedulerEnabled(): Promise<boolean> {
  if (process.env.JOBS_DISABLED === 'true') return false;
  const v = await getSetting('jobs.enabled');
  return v !== '0' && v !== 'false';
}

/** Chay moi tac vu den han (goi moi phut boi bo lap lich hoac cron ben ngoai) */
export async function runDueJobs(now: Date = new Date()): Promise<RunOutcome[]> {
  ensureRegistered();
  if (!(await schedulerEnabled())) return [];
  const outcomes: RunOutcome[] = [];
  for (const def of listJobs()) {
    const last = await lastRunAt(def.key);
    if (!last && needsBaseline(def.schedule)) {
      // Lan dau thay tac vu thang/nam: chi ghi moc, cho toi ky tiep theo moi chay
      await insertRow('scheduled_job_runs', {
        job_key: def.key,
        trigger_type: 'baseline',
        status: 'skipped',
        message: 'Khởi tạo lịch chạy, sẽ chạy ở kỳ kế tiếp',
        started_at: toDateTimeString(now),
        finished_at: toDateTimeString(now),
      });
      continue;
    }
    if (isDue(def.schedule, last, now)) outcomes.push(await runJob(def, 'schedule'));
  }
  return outcomes;
}

/** Danh sach tac vu kem lan chay gan nhat (khong tinh moc khoi tao) */
export async function listJobOverviews(): Promise<JobOverview[]> {
  ensureRegistered();
  const latest = await query<JobRunRecord>(
    `SELECT r.* FROM scheduled_job_runs r
     JOIN (SELECT job_key, MAX(id) AS id FROM scheduled_job_runs WHERE trigger_type <> 'baseline' GROUP BY job_key) m ON m.id = r.id`,
  );
  const map = new Map(latest.map((r) => [r.job_key, r]));
  return listJobs().map((j) => ({ key: j.key, name: j.name, description: j.description, schedule: j.schedule, last_run: map.get(j.key) ?? null }));
}

export async function listJobRuns(limit = 50, jobKey?: string): Promise<JobRunWithUser[]> {
  return query<JobRunWithUser>(
    `SELECT r.*, u.full_name AS triggered_by_name FROM scheduled_job_runs r
     LEFT JOIN users u ON u.id = r.triggered_by
     WHERE r.trigger_type <> 'baseline' ${jobKey ? 'AND r.job_key = ?' : ''}
     ORDER BY r.id DESC LIMIT ?`,
    jobKey ? [jobKey, limit] : [limit],
  );
}

/** Ten tac vu theo khoa (de hien thi lich su) */
export function jobNameMap(): Record<string, string> {
  ensureRegistered();
  return Object.fromEntries(listJobs().map((j) => [j.key, j.name]));
}
