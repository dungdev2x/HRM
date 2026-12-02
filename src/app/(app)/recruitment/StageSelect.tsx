'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useFeedback } from '@/components/feedback/ConfirmProvider';
import { SelectField } from '@/components/ui/SelectField';
import { apiRequest } from '@/lib/client-api';
import { CANDIDATE_STAGE_LABELS, CANDIDATE_STAGES, type CandidateStage } from '@/types';

/** O chon doi giai doan ung vien (khong cho chon "Da tuyen" - phai qua form tuyen) */
export function StageSelect({ candidateId, stage }: { candidateId: number; stage: CandidateStage }) {
  const router = useRouter();
  const { toast } = useFeedback();
  const [loading, setLoading] = useState(false);

  async function onChange(next: CandidateStage) {
    if (next === stage) return;
    setLoading(true);
    const res = await apiRequest(`/api/candidates/${candidateId}/stage`, 'POST', { stage: next });
    setLoading(false);
    if (!res.success) {
      toast(res.error, 'error');
      return;
    }
    router.refresh();
  }

  if (stage === 'hired') return <span className="text-xs text-emerald-700">Đã tuyển</span>;
  return (
    <SelectField
      size="sm"
      value={stage}
      disabled={loading}
      clearable={false}
      searchable={false}
      onChange={(v) => onChange(v as CandidateStage)}
      options={CANDIDATE_STAGES.filter((s) => s !== 'hired').map((s) => ({ value: s, label: CANDIDATE_STAGE_LABELS[s] }))}
    />
  );
}
