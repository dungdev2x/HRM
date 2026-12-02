'use client';

import { Dialog, DialogBackdrop, DialogPanel, DialogTitle } from '@headlessui/react';
import { useState, type ReactNode } from 'react';
import { buttonClass, type ButtonSize, type ButtonVariant } from './Button';
import { useT } from '@/components/providers/UiPrefsProvider';
import { EntityForm, type EntityFormProps } from './EntityForm';

/** Noi dung modal form (khong gom nut mo) */
export interface ModalFormContentProps extends Omit<EntityFormProps, 'onSuccess' | 'onCancel' | 'cancelHref'> {
  /** Tieu de modal */
  title: string;
  description?: string;
  /** Do rong modal: md (1 cot rong vua) / lg (form 2 cot) */
  size?: 'md' | 'lg';
}

export interface ModalFormProps extends ModalFormContentProps {
  /** Nhan nut mo modal */
  triggerLabel: ReactNode;
  triggerVariant?: ButtonVariant;
  triggerSize?: ButtonSize;
}

const WIDTH: Record<NonNullable<ModalFormContentProps['size']>, string> = {
  md: 'max-w-lg',
  lg: 'max-w-2xl',
};

/**
 * Hop thoai chua form tao / sua (dieu khien tu ben ngoai: open + onClose).
 * Dung truc tiep khi can mo tu menu thao tac; con lai dung ModalForm (co san nut mo).
 */
export function ModalFormDialog({
  open,
  onClose,
  title,
  description,
  size = 'lg',
  ...formProps
}: ModalFormContentProps & { open: boolean; onClose: () => void }) {
  const t = useT();
  return (
    <Dialog open={open} onClose={onClose} className="relative z-50">
      <DialogBackdrop transition className="fixed inset-0 bg-slate-900/40 transition-opacity duration-150 data-closed:opacity-0" />
      <div className="fixed inset-0 overflow-y-auto">
        <div className="flex min-h-full items-start justify-center p-4 sm:items-center sm:p-6">
          <DialogPanel
            transition
            className={`w-full ${WIDTH[size]} rounded-xl bg-white shadow-xl transition duration-150 ease-out data-closed:scale-95 data-closed:opacity-0`}
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
              <div>
                <DialogTitle className="text-base font-semibold text-slate-900">{title}</DialogTitle>
                {description && <p className="mt-0.5 text-sm text-slate-500">{description}</p>}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label={t('common.close')}
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" className="h-5 w-5">
                  <path d="M6.28 5.22a.75.75 0 0 0-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 1 0 1.06 1.06L10 11.06l3.72 3.72a.75.75 0 1 0 1.06-1.06L11.06 10l3.72-3.72a.75.75 0 0 0-1.06-1.06L10 8.94 6.28 5.22Z" />
                </svg>
              </button>
            </div>
            <div className="px-6 py-5">
              {/* Moi lan mo, form duoc tao moi tu initialValues (Dialog go noi dung khi dong) */}
              {open && <EntityForm {...formProps} onSuccess={onClose} onCancel={onClose} />}
            </div>
          </DialogPanel>
        </div>
      </div>
    </Dialog>
  );
}

/**
 * Nut mo modal chua form tao / sua.
 * Luu thanh cong -> dong modal va tai lai du lieu trang (hoac chuyen trang neu co redirectTo).
 */
export function ModalForm({ triggerLabel, triggerVariant = 'primary', triggerSize = 'md', ...content }: ModalFormProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={buttonClass(triggerVariant, triggerSize)}>
        {triggerLabel}
      </button>
      <ModalFormDialog open={open} onClose={() => setOpen(false)} {...content} />
    </>
  );
}
