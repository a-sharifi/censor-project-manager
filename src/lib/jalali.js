import * as jal from 'jalaali-js';

export const MONTHS = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];
// Saturday-first week (Iranian calendar)
export const WEEKDAYS = ['شنبه', 'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه'];
export const WEEKDAYS_SHORT = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'];

export const weekdayIndex = (d) => (d.getDay() + 1) % 7;

export function toJ(date) {
  const { jy, jm, jd } = jal.toJalaali(date);
  return { jy, jm, jd };
}

export function fromJ(jy, jm, jd, h = 12, min = 0) {
  const g = jal.toGregorian(jy, jm, jd);
  return new Date(g.gy, g.gm - 1, g.gd, h, min, 0, 0);
}

export const monthLength = (jy, jm) => jal.jalaaliMonthLength(jy, jm);

export const startOfDay = (d) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
};

export const addDays = (d, n) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};

export const daysBetween = (a, b) => Math.round((startOfDay(b) - startOfDay(a)) / 86400000);

export const dayKey = (d) => {
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
};

/** Absolute month index of a Jalali month: jy*12 + (jm-1) */
export const monthIndex = (d) => {
  const { jy, jm } = toJ(d);
  return jy * 12 + (jm - 1);
};

export const monthFromIndex = (idx) => ({ jy: Math.floor(idx / 12), jm: (idx % 12) + 1 });
