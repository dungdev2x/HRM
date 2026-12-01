import { buttonClass } from './Button';

export interface ExportButtonsProps {
  /**
   * Duong dan API xuat, vd '/api/exports/employees'.
   * Nut se goi `${endpoint}?format=xlsx|pdf&<params>`.
   */
  endpoint: string;
  /** Bo loc hien tai (searchParams cua trang) de file xuat khop voi danh sach dang xem */
  params?: Record<string, string | undefined>;
  formats?: ('xlsx' | 'pdf')[];
}

function buildHref(endpoint: string, format: string, params: Record<string, string | undefined>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '' && k !== 'page') sp.set(k, v);
  }
  sp.set('format', format);
  return `${endpoint}?${sp.toString()}`;
}

/** Cap nut "Excel" / "PDF" tai file bao cao theo bo loc hien tai */
export function ExportButtons({ endpoint, params = {}, formats = ['xlsx', 'pdf'] }: ExportButtonsProps) {
  return (
    <span className="inline-flex gap-1" data-tour="export-buttons">
      {formats.includes('xlsx') && (
        <a href={buildHref(endpoint, 'xlsx', params)} download className={buttonClass('secondary', 'md')} title="Tải file Excel theo bộ lọc hiện tại">
          ⬇ Excel
        </a>
      )}
      {formats.includes('pdf') && (
        <a href={buildHref(endpoint, 'pdf', params)} download className={buttonClass('secondary', 'md')} title="Tải file PDF theo bộ lọc hiện tại">
          ⬇ PDF
        </a>
      )}
    </span>
  );
}
