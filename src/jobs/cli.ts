/**
 * Chay tac vu tu dong lenh (dung voi cron cua he dieu hanh neu tat bo lap lich trong tien trinh).
 *
 *   npx tsx --conditions=react-server src/jobs/cli.ts --due           -> chay cac tac vu den han
 *   npx tsx --conditions=react-server src/jobs/cli.ts email.send_pending -> chay 1 tac vu
 *   npx tsx --conditions=react-server src/jobs/cli.ts --list          -> liet ke tac vu
 */
import 'dotenv/config';
import { getPool } from '@/lib/db';
import { registerBuiltinJobs } from './definitions';
import { getJob, listJobs } from './registry';
import { runDueJobs, runJob } from './runner';

async function main(): Promise<void> {
  registerBuiltinJobs();
  const arg = process.argv[2] ?? '--due';
  if (arg === '--list') {
    console.table(listJobs().map((j) => ({ key: j.key, schedule: j.schedule, name: j.name })));
  } else if (arg === '--due') {
    console.table(await runDueJobs());
  } else {
    const def = getJob(arg);
    if (!def) throw new Error(`Không có tác vụ ${arg}`);
    console.log(await runJob(def, 'manual'));
  }
  await getPool().end();
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
