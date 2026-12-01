/**
 * Doc so tien thanh chu tieng Viet (pure function, dung ca client lan server).
 *   numberToVietnameseWords(29794091) -> "Hai mươi chín triệu bảy trăm chín mươi tư nghìn không trăm chín mươi mốt đồng"
 */

const DIGITS = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];

/** Doc 1 nhom 3 chu so; full = doc day du "không trăm ..." (nhom khong dung dau) */
function readTriple(n: number, full: boolean): string {
  const h = Math.floor(n / 100);
  const t = Math.floor((n % 100) / 10);
  const u = n % 10;
  const parts: string[] = [];
  if (full || h > 0) parts.push(`${DIGITS[h]} trăm`);
  if (t === 0) {
    if (u > 0) {
      if (full || h > 0) parts.push('linh');
      parts.push(DIGITS[u]);
    }
  } else if (t === 1) {
    parts.push('mười');
    if (u === 5) parts.push('lăm');
    else if (u > 0) parts.push(DIGITS[u]);
  } else {
    parts.push(`${DIGITS[t]} mươi`);
    if (u === 1) parts.push('mốt');
    else if (u === 4) parts.push('tư');
    else if (u === 5) parts.push('lăm');
    else if (u > 0) parts.push(DIGITS[u]);
  }
  return parts.join(' ');
}

/** Ten don vi cua nhom thu i (0 = don vi, 1 = nghin, 2 = trieu, 3 = ty, 4 = nghin ty...) */
function groupUnit(i: number): string {
  if (i === 0) return '';
  const base = ['tỷ', 'nghìn', 'triệu'][i % 3];
  const extraTy = Math.floor((i - 1) / 3);
  return [base, ...Array<string>(extraTy).fill('tỷ')].join(' ');
}

/** Doc so nguyen thanh chu (khong kem "đồng"), viet thuong */
export function readVietnameseNumber(value: number): string {
  let n = Math.round(Math.abs(value));
  if (n === 0) return 'không';
  const groups: number[] = [];
  while (n > 0) {
    groups.push(n % 1000);
    n = Math.floor(n / 1000);
  }
  const words: string[] = [];
  for (let i = groups.length - 1; i >= 0; i--) {
    const g = groups[i];
    if (g === 0) continue;
    const unit = groupUnit(i);
    words.push(`${readTriple(g, i < groups.length - 1)}${unit ? ` ${unit}` : ''}`);
  }
  return `${value < 0 ? 'âm ' : ''}${words.join(' ')}`;
}

/** So tien bang chu, viet hoa chu dau, kem "đồng" */
export function numberToVietnameseWords(value: number): string {
  const text = `${readVietnameseNumber(value)} đồng`;
  return text.charAt(0).toUpperCase() + text.slice(1);
}
