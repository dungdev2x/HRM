/**
 * Tao cap khoa VAPID cho thong bao day (Web Push).
 *   npx tsx scripts/generate-vapid.ts
 * Chep 2 dong ket qua vao file .env roi khoi dong lai ung dung.
 */
import * as webpush from 'web-push';

const keys = webpush.generateVAPIDKeys();
console.log('# Dan vao file .env');
console.log(`VAPID_PUBLIC_KEY=${keys.publicKey}`);
console.log(`VAPID_PRIVATE_KEY=${keys.privateKey}`);
console.log('VAPID_SUBJECT=mailto:admin@congty.vn');
