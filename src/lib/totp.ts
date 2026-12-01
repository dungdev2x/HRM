import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

/**
 * TOTP (RFC 6238) - HMAC-SHA1, buoc 30 giay, 6 chu so.
 * Tuong thich Google Authenticator, Microsoft Authenticator, Authy...
 * Ham thuan (chi dung node:crypto) de test doc lap.
 */

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export const TOTP_STEP_SECONDS = 30;
export const TOTP_DIGITS = 6;

export function base32Encode(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += BASE32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += BASE32[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(input: string): Buffer {
  const clean = input.toUpperCase().replace(/=+$/, '').replace(/\s/g, '');
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of clean) {
    const idx = BASE32.indexOf(ch);
    if (idx < 0) throw new Error('Chuỗi base32 không hợp lệ');
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

/** Sinh khoa bi mat ngau nhien 160 bit (base32) */
export function generateTotpSecret(): string {
  return base32Encode(randomBytes(20));
}

/** Ma HOTP cho bo dem chi dinh */
export function hotp(secret: string, counter: number): string {
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(counter));
  const hmac = createHmac('sha1', base32Decode(secret)).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0xf;
  const code = (hmac.readUInt32BE(offset) & 0x7fffffff) % 10 ** TOTP_DIGITS;
  return String(code).padStart(TOTP_DIGITS, '0');
}

/** Ma TOTP tai thoi diem (ms) */
export function generateTotp(secret: string, timeMs: number = Date.now()): string {
  return hotp(secret, Math.floor(timeMs / 1000 / TOTP_STEP_SECONDS));
}

/** Kiem tra ma, cho phep lech +-window buoc thoi gian (mac dinh 1 = +-30s) */
export function verifyTotp(secret: string, code: string, window = 1, timeMs: number = Date.now()): boolean {
  const clean = code.replace(/\s/g, '');
  if (!/^\d{6}$/.test(clean)) return false;
  const counter = Math.floor(timeMs / 1000 / TOTP_STEP_SECONDS);
  for (let i = -window; i <= window; i++) {
    const expected = Buffer.from(hotp(secret, counter + i));
    if (timingSafeEqual(expected, Buffer.from(clean))) return true;
  }
  return false;
}

/** Link otpauth:// de tao ma QR */
export function totpAuthUrl(secret: string, account: string, issuer = 'HRM System'): string {
  const label = encodeURIComponent(`${issuer}:${account}`);
  return `otpauth://totp/${label}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=${TOTP_DIGITS}&period=${TOTP_STEP_SECONDS}`;
}

/** Sinh n ma khoi phuc dang xxxx-xxxx */
export function generateRecoveryCodes(n = 8): string[] {
  return Array.from({ length: n }, () => {
    const hex = randomBytes(4).toString('hex');
    return `${hex.slice(0, 4)}-${hex.slice(4)}`;
  });
}

export function hashRecoveryCode(code: string): string {
  return createHash('sha256').update(code.trim().toLowerCase()).digest('hex');
}
