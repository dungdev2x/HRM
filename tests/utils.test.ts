import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { formatValue, niceScale } from '../src/components/charts/theme';
import { isDue, latestAnchor, parseVnDateTime, vnTime } from '../src/jobs/schedule';
import { eachDate, isoWeekday, listWorkingDays, monthRange, parseDate } from '../src/lib/workdays';

describe('workdays', () => {
  it('eachDate bao gom 2 dau mut', () => {
    assert.deepEqual(eachDate('2026-11-28', '2026-12-01'), ['2026-11-28', '2026-11-29', '2026-11-30', '2026-12-01']);
  });
  it('isoWeekday: 1 = Thu 2, 7 = Chu nhat', () => {
    assert.equal(isoWeekday(parseDate('2026-11-30')), 1);
    assert.equal(isoWeekday(parseDate('2026-11-29')), 7);
  });
  it('monthRange xu ly thang 2 / nam nhuan', () => {
    assert.deepEqual(monthRange(2028, 2), { start: '2028-02-01', end: '2028-02-29' });
    assert.deepEqual(monthRange(2026, 12), { start: '2026-12-01', end: '2026-12-31' });
  });
  it('listWorkingDays bo cuoi tuan va ngay le (co so cho tinh ngay nghi phep)', () => {
    // Thang 11/2026 co 21 ngay T2-T6
    assert.equal(listWorkingDays('2026-11-01', '2026-11-30').length, 21);
    const holidays = new Set(['2026-11-20']);
    assert.equal(listWorkingDays('2026-11-16', '2026-11-22', { holidays }).length, 4);
    // Lam ca thu 7
    assert.equal(listWorkingDays('2026-11-16', '2026-11-22', { workWeekdays: [1, 2, 3, 4, 5, 6] }).length, 6);
  });
});

describe('bieu do', () => {
  it('niceScale chia truc dep', () => {
    assert.deepEqual(niceScale(87), { max: 100, ticks: [0, 25, 50, 75, 100] });
    assert.deepEqual(niceScale(0), { max: 1, ticks: [0, 1] });
    assert.equal(niceScale(1_234_000).max, 1_500_000);
  });
  it('formatValue theo kieu', () => {
    assert.equal(formatValue(1234567, 'number'), '1.234.567');
    assert.equal(formatValue(12.345, 'percent'), '12,3%');
    assert.match(formatValue(1500000, 'currency'), /^1\.500\.000\s?₫$/);
    assert.equal(formatValue(2.25, 'decimal'), '2,3');
  });
});

describe('lich tac vu (gio Viet Nam)', () => {
  const now = vnTime(2026, 11, 1, 8); // 08:00 ngay 1/12/2026 gio VN
  it('moc chay gan nhat', () => {
    assert.equal(latestAnchor('daily_0700', now).getTime(), vnTime(2026, 11, 1, 7).getTime());
    assert.equal(latestAnchor('daily_0700', vnTime(2026, 11, 1, 6)).getTime(), vnTime(2026, 10, 30, 7).getTime());
    assert.equal(latestAnchor('monthly_first_day', now).getTime(), vnTime(2026, 11, 1, 1).getTime());
    assert.equal(latestAnchor('yearly_jan_1', now).getTime(), vnTime(2026, 0, 1, 1).getTime());
  });
  it('den han khi lan chay cuoi truoc moc', () => {
    assert.ok(isDue('daily_0700', vnTime(2026, 10, 30, 7), now));
    assert.ok(!isDue('daily_0700', vnTime(2026, 11, 1, 7), now));
    assert.ok(isDue('every_5_minutes', new Date(now.getTime() - 6 * 60_000), now));
    assert.ok(!isDue('every_5_minutes', new Date(now.getTime() - 2 * 60_000), now));
  });
  it('tac vu thang/nam chua co moc thi khong chay ngay', () => {
    assert.ok(!isDue('yearly_jan_1', null, now));
    assert.ok(!isDue('monthly_first_day', null, now));
    assert.ok(isDue('daily_0100', null, now));
  });
  it('doc gio VN tu DB', () => {
    assert.equal(parseVnDateTime('2026-12-01 07:00:00').getTime(), vnTime(2026, 11, 1, 7).getTime());
  });
});
