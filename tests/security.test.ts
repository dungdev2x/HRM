import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { checkPasswordPolicy } from '../src/lib/password-policy';
import {
  base32Decode,
  base32Encode,
  generateRecoveryCodes,
  generateTotp,
  generateTotpSecret,
  hashRecoveryCode,
  hotp,
  verifyTotp,
} from '../src/lib/totp';

// Khoa mau RFC 6238: "12345678901234567890" (ASCII)
const RFC_SECRET = base32Encode(Buffer.from('12345678901234567890'));

describe('base32', () => {
  it('ma hoa / giai ma hai chieu', () => {
    assert.equal(RFC_SECRET, 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
    assert.equal(base32Decode(RFC_SECRET).toString(), '12345678901234567890');
  });
});

describe('TOTP (RFC 6238, 6 chu so)', () => {
  it('khop vector chuan', () => {
    // RFC 6238 SHA1: T=59 -> 94287082, T=1111111109 -> 07081804, T=1234567890 -> 89005924 (lay 6 so cuoi)
    assert.equal(generateTotp(RFC_SECRET, 59_000), '287082');
    assert.equal(generateTotp(RFC_SECRET, 1_111_111_109_000), '081804');
    assert.equal(generateTotp(RFC_SECRET, 1_234_567_890_000), '005924');
  });
  it('HOTP RFC 4226 counter 0..1', () => {
    assert.equal(hotp(RFC_SECRET, 0), '755224');
    assert.equal(hotp(RFC_SECRET, 1), '287082');
  });
  it('cho phep lech +-1 buoc, tu choi ma sai / sai dinh dang', () => {
    const secret = generateTotpSecret();
    const now = 1_700_000_000_000;
    assert.ok(verifyTotp(secret, generateTotp(secret, now), 1, now));
    assert.ok(verifyTotp(secret, generateTotp(secret, now - 30_000), 1, now));
    assert.ok(!verifyTotp(secret, generateTotp(secret, now - 90_000), 1, now));
    assert.ok(!verifyTotp(secret, 'abcdef', 1, now));
    assert.ok(!verifyTotp(secret, '12345', 1, now));
  });
  it('ma khoi phuc: 8 ma dang xxxx-xxxx, bam khong phan biet hoa thuong', () => {
    const codes = generateRecoveryCodes();
    assert.equal(codes.length, 8);
    for (const c of codes) assert.match(c, /^[0-9a-f]{4}-[0-9a-f]{4}$/);
    assert.equal(hashRecoveryCode(codes[0]), hashRecoveryCode(` ${codes[0].toUpperCase()} `));
  });
});

describe('chinh sach mat khau', () => {
  const policy = { minLength: 8, requireComplexity: true };
  it('hop le', () => {
    assert.deepEqual(checkPasswordPolicy('Abcdef12', policy), []);
  });
  it('qua ngan / thieu chu hoa / thuong / so', () => {
    assert.ok(checkPasswordPolicy('Ab1', policy).some((e) => e.includes('tối thiểu 8')));
    assert.ok(checkPasswordPolicy('abcdefg1', policy).some((e) => e.includes('in hoa')));
    assert.ok(checkPasswordPolicy('ABCDEFG1', policy).some((e) => e.includes('chữ thường')));
    assert.ok(checkPasswordPolicy('Abcdefgh', policy).some((e) => e.includes('chữ số')));
  });
  it('tat do phuc tap thi chi xet do dai', () => {
    assert.deepEqual(checkPasswordPolicy('abcdef', { minLength: 6, requireComplexity: false }), []);
  });
});
