/** Cac lua chon so dong / trang dung chung cho moi bang (client + server) */
export const PAGE_SIZE_OPTIONS = [5, 10, 20, 50, 100] as const;
export const DEFAULT_PAGE_SIZE = 10;
/** Khoa localStorage luu so dong / trang nguoi dung chon cho bang phan trang phia trinh duyet */
export const PAGE_SIZE_STORAGE_KEY = 'hrm_page_size';

/** Doc so dong / trang tu query (?per_page=); chi nhan cac gia tri trong PAGE_SIZE_OPTIONS */
export function parsePageSize(value: string | string[] | undefined, fallback: number = DEFAULT_PAGE_SIZE): number {
  const n = Number(Array.isArray(value) ? value[0] : value);
  return (PAGE_SIZE_OPTIONS as readonly number[]).includes(n) ? n : fallback;
}
