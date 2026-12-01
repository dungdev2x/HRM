import 'server-only';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

/**
 * Ma hoa du lieu nhay cam luu trong DB (vd khoa 2FA) bang AES-256-GCM.
 * Khoa ma hoa suy ra tu AUTH_SECRET -> doi AUTH_SECRET se lam mat hieu luc cac khoa 2FA da luu.
 * Dinh dang luu: v1:<iv base64>:<tag base64>:<ciphertext base64>
 */

function key(): Buffer {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error('AUTH_SECRET chưa được cấu hình');
  return createHash('sha256').update(`hrm-secret-box:${secret}`).digest();
}

export function encryptSecret(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(), iv);
  const enc = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return `v1:${iv.toString('base64')}:${cipher.getAuthTag().toString('base64')}:${enc.toString('base64')}`;
}

export function decryptSecret(stored: string): string {
  const [ver, iv, tag, data] = stored.split(':');
  if (ver !== 'v1' || !iv || !tag || !data) throw new Error('Dữ liệu mã hóa không hợp lệ');
  const decipher = createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'base64'));
  decipher.setAuthTag(Buffer.from(tag, 'base64'));
  return Buffer.concat([decipher.update(Buffer.from(data, 'base64')), decipher.final()]).toString('utf8');
}
