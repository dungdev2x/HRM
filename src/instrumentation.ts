/**
 * Khoi dong bo lap lich tac vu dinh ky khi may chu Next.js chay (chi runtime nodejs, khong chay luc build).
 *
 * Moi phut goi noi bo POST /api/system/jobs/tick (kem token suy ra tu AUTH_SECRET); route do chay cac tac vu den han.
 * Dung HTTP thay vi import truc tiep vi cac service dung 'server-only', chi nap duoc trong route handler.
 *
 * Bien moi truong:
 *   JOBS_DISABLED=true   -> tat bo lap lich trong tien trinh (vd khi dung cron ngoai: npx tsx --conditions=react-server src/jobs/cli.ts --due)
 *   JOBS_TICK_URL        -> dia chi goi noi bo (mac dinh http://127.0.0.1:${PORT || 3000})
 */
declare global {
  // eslint-disable-next-line no-var
  var __hrmSchedulerStarted: boolean | undefined;
}

export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  if (process.env.NEXT_PHASE === 'phase-production-build') return;
  if (process.env.JOBS_DISABLED === 'true' || globalThis.__hrmSchedulerStarted) return;
  globalThis.__hrmSchedulerStarted = true;

  const { jobTickToken, JOB_TICK_HEADER } = await import('./jobs/tick-token');
  const base = (process.env.JOBS_TICK_URL ?? `http://127.0.0.1:${process.env.PORT ?? 3000}`).replace(/\/$/, '');
  const token = jobTickToken();

  const tick = async (): Promise<void> => {
    try {
      await fetch(`${base}/api/system/jobs/tick`, { method: 'POST', headers: { [JOB_TICK_HEADER]: token } });
    } catch {
      // May chu chua san sang / dang tat: bo qua, thu lai o nhip sau
    }
  };
  // Cho may chu lang nghe xong roi moi bat dau
  setTimeout(() => {
    void tick();
    setInterval(() => void tick(), 60_000).unref();
  }, 20_000).unref();
}
