import { withAuth } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { listAllTransactions, transactionFilterFromParams } from '@/services/finance.service';
import {
  CATEGORY_TYPE_LABELS,
  PAYMENT_METHOD_LABELS,
  TRANSACTION_REFERENCE_TYPE_LABELS,
} from '@/types';

function csvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  const s = String(value);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** GET /api/finance-transactions/export?... -> file CSV (UTF-8 BOM de Excel doc dung tieng Viet) */
export const GET = withAuth(
  async ({ req }) => {
    const rows = await listAllTransactions(transactionFilterFromParams(req.nextUrl.searchParams));
    const header = ['Số chứng từ', 'Ngày', 'Loại', 'Danh mục', 'Phòng ban', 'Nhân viên', 'Số tiền', 'Phương thức', 'Nguồn', 'Diễn giải'];
    const lines = rows.map((r) =>
      [
        r.transaction_no,
        formatDate(r.transaction_date),
        CATEGORY_TYPE_LABELS[r.transaction_type],
        r.category_name,
        r.department_name,
        r.employee_name,
        r.amount,
        PAYMENT_METHOD_LABELS[r.payment_method],
        TRANSACTION_REFERENCE_TYPE_LABELS[r.reference_type],
        r.description,
      ]
        .map(csvCell)
        .join(','),
    );
    const csv = `﻿${[header.join(','), ...lines].join('\r\n')}`;
    return new Response(csv, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="so-thu-chi-${new Date().toISOString().slice(0, 10)}.csv"`,
      },
    });
  },
  { module: 'finance', action: 'manage' },
);
