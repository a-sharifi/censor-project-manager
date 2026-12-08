import { MONTHS, WEEKDAYS, toJ, weekdayIndex, monthFromIndex } from './jalali.js';

let digits = 'fa';
export const setDigits = (v) => {
  digits = v === 'en' ? 'en' : 'fa';
};
export const getDigits = () => digits;

const FA = '۰۱۲۳۴۵۶۷۸۹';
export const toFa = (s) => String(s).replace(/\d/g, (d) => FA[d]);
export const toEn = (s) =>
  String(s ?? '')
    .replace(/[۰-۹]/g, (d) => String(FA.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[٬,،]/g, '')
    .replace(/٫/g, '.');

/** localized number */
export function num(n, maxFrac = 0) {
  if (n == null || Number.isNaN(Number(n))) return '—';
  const s = Number(n).toLocaleString('en-US', { maximumFractionDigits: maxFrac });
  if (digits === 'en') return s;
  return toFa(s).replace(/,/g, '٬').replace(/\./g, '٫');
}

export const pad2 = (n) => String(n).padStart(2, '0');
export const raw = (s) => (digits === 'fa' ? toFa(s) : String(s));

export const money = (n) => num(Math.round(n || 0));
export const TOMAN = 'تومان';

/** 1_250_000 → "۱٫۲۵ میلیون" */
export function compactMoney(n) {
  const v = Math.abs(n || 0);
  const sign = n < 0 ? '-' : '';
  if (v >= 1e9) return sign + num(v / 1e9, 2) + ' میلیارد';
  if (v >= 1e6) return sign + num(v / 1e6, 2) + ' میلیون';
  if (v >= 1e3) return sign + num(v / 1e3, 1) + ' هزار';
  return sign + num(v);
}

/** seconds with 1 decimal */
export const sec = (s) => num(s || 0, 1);

/** m:ss or h:mm:ss */
export function clock(totalSec) {
  const t = Math.max(0, Math.round(totalSec || 0));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = t % 60;
  return raw(h ? `${h}:${pad2(m)}:${pad2(s)}` : `${m}:${pad2(s)}`);
}

/** "۲ دقیقه و ۳ ثانیه" */
export function longDur(totalSec) {
  const t = Math.max(0, Math.round(totalSec || 0));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = t % 60;
  const parts = [];
  if (h) parts.push(`${num(h)} ساعت`);
  if (m) parts.push(`${num(m)} دقیقه`);
  if (s || !parts.length) parts.push(`${num(s)} ثانیه`);
  return parts.join(' و ');
}

export const mins = (s) => num((s || 0) / 60, 2);

export const pct = (v, frac = 0) => `${num((v || 0) * 100, frac)}٪`;

export function bytes(n) {
  if (!n) return '—';
  const u = ['B', 'KB', 'MB', 'GB', 'TB'];
  let i = 0;
  let v = n;
  while (v >= 1024 && i < u.length - 1) {
    v /= 1024;
    i += 1;
  }
  return `${num(v, v < 10 && i ? 1 : 0)} ${u[i]}`;
}

/* ---------- Jalali dates ---------- */
const toDate = (x) => (x instanceof Date ? x : new Date(x));

export function fmtDate(x) {
  if (!x) return '—';
  const { jy, jm, jd } = toJ(toDate(x));
  return raw(`${jy}/${pad2(jm)}/${pad2(jd)}`);
}

export function fmtDateLong(x) {
  if (!x) return '—';
  const { jy, jm, jd } = toJ(toDate(x));
  return `${num(jd)} ${MONTHS[jm - 1]} ${raw(jy)}`;
}

export function fmtDayMonth(x) {
  const { jm, jd } = toJ(toDate(x));
  return `${num(jd)} ${MONTHS[jm - 1]}`;
}

export function fmtWeekday(x) {
  return WEEKDAYS[weekdayIndex(toDate(x))];
}

export function fmtTime(x) {
  if (!x) return '';
  const d = toDate(x);
  return raw(`${pad2(d.getHours())}:${pad2(d.getMinutes())}`);
}

export function fmtDateTime(x) {
  if (!x) return '—';
  return `${fmtDate(x)} · ${fmtTime(x)}`;
}

export function fmtMonthIdx(idx, withYear = false) {
  const { jy, jm } = monthFromIndex(idx);
  return withYear ? `${MONTHS[jm - 1]} ${raw(jy)}` : MONTHS[jm - 1];
}

export function relDays(n) {
  if (n === 0) return 'امروز';
  if (n === 1) return 'فردا';
  if (n === -1) return 'دیروز';
  if (n > 0) return `${num(n)} روز دیگر`;
  return `${num(-n)} روز پیش`;
}

/** stable hue from a string, used for project colour identity */
export function hueOf(str = '') {
  let h = 0;
  for (let i = 0; i < str.length; i += 1) h = (h * 31 + str.charCodeAt(i)) % 360;
  return h;
}
