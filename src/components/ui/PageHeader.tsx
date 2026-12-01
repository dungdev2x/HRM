import type { ReactNode } from 'react';
import { Breadcrumbs, type Breadcrumb } from '@/components/layout/Breadcrumbs';

export type { Breadcrumb };

export interface PageHeaderProps {
  title: string;
  description?: string;
  /**
   * Duong dan cap tren (trang chi tiet / them / sua).
   * Cap "nhom" tren sidebar duoc tu them vao dau neu chua co.
   * Trang danh sach khong can truyen: da co thanh tab cua nhom.
   */
  breadcrumbs?: Breadcrumb[];
  actions?: ReactNode;
}

export function PageHeader({ title, description, breadcrumbs, actions }: PageHeaderProps) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {breadcrumbs && breadcrumbs.length > 0 && <Breadcrumbs items={breadcrumbs} />}
        <h1 className="text-2xl font-semibold text-slate-900" data-tour="page-title">
          {title}
        </h1>
        {description && <p className="mt-1 text-sm text-slate-500">{description}</p>}
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2" data-tour="page-actions">
          {actions}
        </div>
      )}
    </div>
  );
}
