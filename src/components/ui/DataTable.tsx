import { T as TText } from '@/components/providers/UiPrefsProvider';
import type { ReactNode } from 'react';
import { ClientPagedTable } from './ClientPagedTable';

/** Dinh nghia 1 cot cua bang */
export interface Column<T> {
  /** Khoa duy nhat cua cot (thuong la ten field) */
  key: string;
  header: ReactNode;
  /** Ham render tuy chinh; mac dinh hien thi row[key] */
  render?: (row: T, index: number) => ReactNode;
  className?: string;
  align?: 'left' | 'right' | 'center';
}

export interface DataTableProps<T> {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string | number;
  /** Mac dinh: "Không có dữ liệu" theo ngon ngu nguoi dung */
  emptyText?: ReactNode;
  footer?: ReactNode;
  /**
   * Phan trang phia trinh duyet (mac dinh bat). Tat (false) khi danh sach da phan trang o server
   * bang <Pagination> de khong phan trang hai lan.
   */
  paginate?: boolean;
}

const ALIGN: Record<NonNullable<Column<unknown>['align']>, string> = {
  left: 'text-left',
  right: 'text-right',
  center: 'text-center',
};

/** Bang du lieu dung chung (dung duoc ca trong Server lan Client Component) */
export function DataTable<T>({ columns, rows, rowKey, emptyText, footer, paginate = true }: DataTableProps<T>) {
  const head = (
    <thead>
      <tr>
        {columns.map((c) => (
          <th key={c.key} className={`${ALIGN[c.align ?? 'left']} ${c.className ?? ''}`}>
            {c.header}
          </th>
        ))}
      </tr>
    </thead>
  );
  const empty = (
    <tr>
      <td colSpan={columns.length} className="py-10 text-center text-slate-400">
        {emptyText ?? <TText k="common.no_data" />}
      </td>
    </tr>
  );
  const body = rows.map((row, i) => (
    <tr key={rowKey(row)} className="hover:bg-slate-50/70">
      {columns.map((c) => (
        <td key={c.key} className={`${ALIGN[c.align ?? 'left']} ${c.className ?? ''}`}>
          {c.render ? c.render(row, i) : renderValue((row as Record<string, unknown>)[c.key])}
        </td>
      ))}
    </tr>
  ));

  if (paginate) return <ClientPagedTable head={head} rows={body} empty={empty} footer={footer} />;
  return (
    <div className="overflow-x-auto" data-tour="data-table">
      <table className="table-base">
        {head}
        <tbody className="divide-y divide-slate-100 bg-white">{rows.length === 0 ? empty : body}</tbody>
        {footer && <tfoot className="bg-slate-50 font-medium">{footer}</tfoot>}
      </table>
    </div>
  );
}

function renderValue(value: unknown): ReactNode {
  if (value === null || value === undefined || value === '') return <span className="text-slate-400">—</span>;
  if (typeof value === 'boolean') return value ? 'Có' : 'Không';
  return String(value);
}
