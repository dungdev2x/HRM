/** Doc tham so nam/thang/phong ban cho bang cong */
export interface SummaryParams {
  year: number;
  month: number;
  departmentId?: number;
}

export function parseSummaryParams(sp: URLSearchParams | Record<string, string | undefined>): SummaryParams {
  const get = (k: string): string | undefined => (sp instanceof URLSearchParams ? (sp.get(k) ?? undefined) : sp[k]);
  const now = new Date();
  const year = Number(get('year')) || now.getFullYear();
  const monthRaw = Number(get('month'));
  const month = monthRaw >= 1 && monthRaw <= 12 ? monthRaw : now.getMonth() + 1;
  const dept = Number(get('department_id'));
  return { year, month, departmentId: dept > 0 ? dept : undefined };
}
