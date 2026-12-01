import 'server-only';
import { queryScalar } from '@/lib/db';
import type { EngagementSummary } from '@/types/engagement';
import { getEnpsTrend } from './survey.service';

/** Chi so gan ket tom tat (dung tren bang dieu khien) */
export async function getEngagementSummary(): Promise<EngagementSummary> {
  const [trend, kudos, feedback, surveys] = await Promise.all([
    getEnpsTrend(),
    queryScalar<number>(
      "SELECT COUNT(*) FROM kudos WHERE created_at >= DATE_FORMAT(CURDATE(), '%Y-%m-01')",
    ),
    queryScalar<number>("SELECT COUNT(*) FROM anonymous_feedback WHERE status <> 'resolved'"),
    queryScalar<number>("SELECT COUNT(*) FROM surveys WHERE status = 'open'"),
  ]);
  const last = trend[trend.length - 1];
  return {
    latest_enps: last ? { survey_id: last.survey_id, title: last.title, score: last.score, responses: last.responses } : null,
    kudos_this_month: Number(kudos ?? 0),
    open_feedback: Number(feedback ?? 0),
    open_surveys: Number(surveys ?? 0),
  };
}
