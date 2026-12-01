/** Doc so thanh chu tieng Viet: 15500000 -> "Mười lăm triệu năm trăm nghìn đồng" */

const DIGITS = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];
const UNITS = ['', ' nghìn', ' triệu', ' tỷ'];

/** Doc nhom 3 chu so. full = true khi khong phai nhom dau tien (can doc "không trăm", "lẻ") */
function readTriple(n: number, full: boolean): string {
  const hundreds = Math.floor(n / 100);
  const tens = Math.floor((n % 100) / 10);
  const ones = n % 10;
  const parts: string[] = [];
  if (hundreds > 0 || full) parts.push(`${DIGITS[hundreds]} trăm`);
  if (tens === 0) {
    if (ones > 0 && (hundreds > 0 || full)) parts.push('lẻ');
  } else if (tens === 1) {
    parts.push('mười');
  } else {
    parts.push(`${DIGITS[tens]} mươi`);
  }
  if (ones > 0) {
    if (ones === 1 && tens > 1) parts.push('mốt');
    else if (ones === 5 && tens > 0) parts.push('lăm');
    else if (ones === 4 && tens > 1) parts.push('tư');
    else parts.push(DIGITS[ones]);
  }
  return parts.join(' ');
}

/** Doc so nguyen khong am thanh chu (khong kem don vi tien) */
export function numberToVietnameseWords(value: number): string {
  let n = Math.floor(Math.abs(value));
  if (n === 0) return 'không';
  const groups: number[] = [];
  while (n > 0) {
    groups.push(n % 1000);
    n = Math.floor(n / 1000);
  }
  const words: string[] = [];
  for (let i = groups.length - 1; i >= 0; i--) {
    const g = groups[i];
    if (g === 0) {
      // Nhom "tỷ" van doc don vi khi co cac nhom lon hon (vd 1 nghin ty)
      if (i % 3 === 0 && i > 0 && words.length) words.push(UNITS[3].trim());
      continue;
    }
    const isFirst = i === groups.length - 1;
    const unit = UNITS[i % 3 === 0 && i > 0 ? 3 : i % 3];
    words.push(readTriple(g, !isFirst) + unit);
  }
  return words.join(' ').replace(/\s+/g, ' ').trim();
}

/** Doc so tien: 15500000 -> "Mười lăm triệu năm trăm nghìn đồng" */
export function moneyToVietnameseWords(value: number): string {
  const text = numberToVietnameseWords(value);
  return `${text.charAt(0).toUpperCase()}${text.slice(1)} đồng`;
}
