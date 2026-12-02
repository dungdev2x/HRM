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

function DownloadIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" className="h-4 w-4 shrink-0" aria-hidden="true">
      <path d="M10.75 2.75a.75.75 0 0 0-1.5 0v8.614L6.295 8.235a.75.75 0 1 0-1.09 1.03l4.25 4.5a.75.75 0 0 0 1.09 0l4.25-4.5a.75.75 0 0 0-1.09-1.03l-2.955 3.129V2.75Z" />
      <path d="M3.5 12.75a.75.75 0 0 0-1.5 0v2.5A2.75 2.75 0 0 0 4.75 18h10.5A2.75 2.75 0 0 0 18 15.25v-2.5a.75.75 0 0 0-1.5 0v2.5c0 .69-.56 1.25-1.25 1.25H4.75c-.69 0-1.25-.56-1.25-1.25v-2.5Z" />
    </svg>
  );
}

/** Cap nut "Excel" / "PDF" tai file bao cao theo bo loc hien tai (bieu tuong + chu luon tren 1 dong) */
export function ExportButtons({ endpoint, params = {}, formats = ['xlsx', 'pdf'] }: ExportButtonsProps) {
  return (
    <span className="inline-flex shrink-0 gap-1" data-tour="export-buttons">
      {formats.includes('xlsx') && (
        <a href={buildHref(endpoint, 'xlsx', params)} download className={`${buttonClass('secondary', 'md')} gap-1.5 whitespace-nowrap`} title="Tải file Excel theo bộ lọc hiện tại">
          <DownloadIcon />
          Excel
        </a>
      )}
      {formats.includes('pdf') && (
        <a href={buildHref(endpoint, 'pdf', params)} download className={`${buttonClass('secondary', 'md')} gap-1.5 whitespace-nowrap`} title="Tải file PDF theo bộ lọc hiện tại">
          <DownloadIcon />
          PDF
        </a>
      )}
    </span>
  );
}
