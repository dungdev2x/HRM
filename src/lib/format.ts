/** Cac ham dinh dang hien thi, dung duoc ca client va server */

const currencyFormatter = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 });
const numberFormatter = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 });

export function formatCurrency(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return currencyFormatter.format(value);
}

export function formatNumber(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return numberFormatter.format(value);
}

/** 'YYYY-MM-DD...' -> 'DD/MM/YYYY' */
export function formatDate(value: string | null | undefined): string {
  if (!value) return '—';
  const [y, m, d] = value.slice(0, 10).split('-');
  return d && m && y ? `${d}/${m}/${y}` : value;
}

/** 'YYYY-MM-DD HH:mm:ss' -> 'DD/MM/YYYY HH:mm' */
export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—';
  const time = value.slice(11, 16);
  return `${formatDate(value)}${time ? ` ${time}` : ''}`;
}

/** 'HH:mm:ss' -> 'HH:mm' */
export function formatTime(value: string | null | undefined): string {
  if (!value) return '—';
  return value.length >= 16 ? value.slice(11, 16) : value.slice(0, 5);
}

export function formatMinutes(minutes: number | null | undefined): string {
  if (!minutes) return '0p';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? `${h}g${m ? ` ${m}p` : ''}` : `${m}p`;
}

/** Ngay hom nay theo gio Viet Nam dang YYYY-MM-DD */
export function todayString(): string {
  return toDateString(new Date());
}

/** Date -> 'YYYY-MM-DD' theo mui gio Asia/Ho_Chi_Minh */
export function toDateString(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(date);
}

/** Date -> 'YYYY-MM-DD HH:mm:ss' theo mui gio Asia/Ho_Chi_Minh */
export function toDateTimeString(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
  return `${get('year')}-${get('month')}-${get('day')} ${get('hour') === '24' ? '00' : get('hour')}:${get('minute')}:${get('second')}`;
}

/** Lay gia tri hien thi tu map nhan, tra ve chinh key neu khong co */
export function label<K extends string>(labels: Record<K, string>, key: K | null | undefined): string {
  if (!key) return '—';
  return labels[key] ?? key;
}
