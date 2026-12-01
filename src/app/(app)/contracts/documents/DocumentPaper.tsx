import type { ReactNode } from 'react';

/** Kieu chu cho noi dung van ban (HTML da loc) - dung chung cho xem truoc va trang in */
export const DOC_PROSE =
  'text-[15px] leading-relaxed text-slate-900 [font-family:"Times_New_Roman",Times,serif] ' +
  '[&_p]:mb-2 [&_h1]:mb-3 [&_h1]:text-xl [&_h1]:font-bold [&_h2]:mb-2 [&_h2]:text-lg [&_h2]:font-bold [&_h3]:mb-2 [&_h3]:font-bold ' +
  '[&_ul]:mb-2 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:mb-2 [&_ol]:list-decimal [&_ol]:pl-6 ' +
  '[&_table]:mb-3 [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:border-slate-400 [&_td]:px-2 [&_td]:py-1 ' +
  '[&_th]:border [&_th]:border-slate-400 [&_th]:bg-slate-50 [&_th]:px-2 [&_th]:py-1';

/**
 * Trang giay A4 hien thi HTML van ban.
 * html PHAI la HTML da duoc sanitizeHtml() loc o server.
 */
export function DocumentPaper({ html, children }: { html: string; children?: ReactNode }) {
  return (
    <div className="overflow-x-auto bg-slate-100 py-6 print:bg-white print:py-0">
      <article
        className="mx-auto min-h-[297mm] w-[210mm] max-w-full bg-white px-[20mm] py-[18mm] shadow-md print:min-h-0 print:w-auto print:px-0 print:py-0 print:shadow-none"
        data-tour="document-paper"
      >
        <div className={DOC_PROSE} dangerouslySetInnerHTML={{ __html: html }} />
        {children}
      </article>
    </div>
  );
}
