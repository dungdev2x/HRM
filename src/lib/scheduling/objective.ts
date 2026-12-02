/**
 * HAM MUC TIEU (diem phat - cang thap cang tot)
 *
 *   Cost = W_unmet   * Σ thieu_nguoi(ngay, ca)
 *        + W_balance * Σ ((gio_e - muc_tieu_e) / 8)^2          (can bang gio lam)
 *        + W_night   * Σ (dem_e - muc_tieu_dem_e)^2            (cong bang ca dem, neu bat)
 *        + W_weekend * Σ (cuoi_tuan_e - muc_tieu_ct_e)^2       (cong bang cuoi tuan/ngay le, neu bat)
 *        + W_pref    * so lan xep trai nguyen vong
 *        + W_change  * so o khac lich hien tai                 (neu bat)
 *
 * muc_tieu_e = tong gio can xep * (so ngay co the lam cua e / tong so ngay co the lam)
 * -> nguoi nghi phep nhieu ngay co muc tieu thap hon, khong bi tinh la "thieu gio".
 * Binh phuong do lech phat nang nguoi bi lech nhieu -> day ve phan bo deu.
 */
import { OFF, type Model } from './model';
import type { ScoreBreakdown } from './types';

export function computeCost(m: Model, grid: Int16Array): ScoreBreakdown {
  const { E, D, S, opts } = m;
  const w = opts.weights;
  const covered = new Int32Array(D * S);
  let balance = 0;
  let night = 0;
  let weekend = 0;
  let preference = 0;
  let change = 0;

  for (let e = 0; e < E; e++) {
    let hours = 0;
    let nights = 0;
    let weekends = 0;
    for (let d = 0; d < D; d++) {
      const i = e * D + d;
      const s = grid[i];
      if (!m.fixedMask[i] && s !== m.current[i]) change++;
      if (s === OFF) continue;
      covered[d * S + s]++;
      const shift = m.shifts[s];
      hours += shift.hours;
      if (shift.isNight) nights++;
      if (m.weekend[d]) weekends++;
      if (!m.fixedMask[i]) {
        if (m.prefAny[e] && !m.prefShift[e * S + s]) preference++;
        if (m.prefOff[i]) preference++;
      }
    }
    balance += ((hours - m.targetHours[e]) / 8) ** 2;
    night += (nights - m.nightTarget[e]) ** 2;
    weekend += (weekends - m.weekendTarget[e]) ** 2;
  }

  let unmet = 0;
  for (let k = 0; k < D * S; k++) unmet += Math.max(0, m.demand[k] - covered[k]);

  const parts = {
    unmet: w.unmet * unmet,
    balance: w.balance * balance,
    night: opts.fairness ? w.night * night : 0,
    weekend: opts.fairness ? w.weekend * weekend : 0,
    preference: w.preference * preference,
    change: opts.minimizeChanges ? w.change * change : 0,
  };
  const round = (x: number): number => Math.round(x * 100) / 100;
  return {
    total: round(parts.unmet + parts.balance + parts.night + parts.weekend + parts.preference + parts.change),
    unmet: round(parts.unmet),
    balance: round(parts.balance),
    night: round(parts.night),
    weekend: round(parts.weekend),
    preference: round(parts.preference),
    change: round(parts.change),
  };
}

/**
 * Chi phi bien (xap xi) khi gan ca s cho e vao ngay d - dung de chon nguoi trong pha tham lam.
 * Chi tinh cac thanh phan thay doi, khong can tinh lai toan bo lich.
 */
export function marginalCost(
  m: Model,
  grid: Int16Array,
  hours: Float64Array,
  e: number,
  d: number,
  s: number,
): number {
  const { D, S, opts } = m;
  const w = opts.weights;
  const shift = m.shifts[s];
  const i = e * D + d;
  let cost = w.balance * (((hours[e] + shift.hours - m.targetHours[e]) / 8) ** 2 - ((hours[e] - m.targetHours[e]) / 8) ** 2);
  if (opts.fairness && (shift.isNight || m.weekend[d])) {
    let nights = 0;
    let weekends = 0;
    for (let x = 0; x < D; x++) {
      const v = grid[e * D + x];
      if (v === OFF) continue;
      if (m.shifts[v].isNight) nights++;
      if (m.weekend[x]) weekends++;
    }
    if (shift.isNight) cost += w.night * ((nights + 1 - m.nightTarget[e]) ** 2 - (nights - m.nightTarget[e]) ** 2);
    if (m.weekend[d]) cost += w.weekend * ((weekends + 1 - m.weekendTarget[e]) ** 2 - (weekends - m.weekendTarget[e]) ** 2);
  }
  if (m.prefAny[e] && !m.prefShift[e * S + s]) cost += w.preference;
  if (m.prefOff[i]) cost += w.preference;
  if (opts.minimizeChanges) cost += w.change * (Number(s !== m.current[i]) - Number(OFF !== m.current[i]));
  return cost;
}
