import { api } from './api.js';
import { metrics, overall, fileCost } from './calc.js';
import { fmtDate, fmtTime } from './format.js';

const esc = (v) => {
  const s = String(v ?? '');
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const toCsv = (rows) => '\uFEFF' + rows.map((r) => r.map(esc).join(',')).join('\r\n');
const lat = (s) => String(s).replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));

export async function exportProjectCsv(p) {
  const m = metrics(p);
  const rows = [
    ['پروژه', p.name],
    ['نرخ (تومان بر دقیقه)', p.rate],
    ['شروع', lat(fmtDate(p.createdAt))],
    ['پایان', p.finishedAt ? lat(fmtDate(p.finishedAt)) : ''],
    [],
    ['ردیف', 'فایل', 'پوشه', 'مدت (ثانیه)', 'فریم', 'مبلغ (تومان)', 'وضعیت', 'تاریخ انجام', 'ساعت', 'یادداشت'],
    ...p.files.map((f, i) => [
      i + 1,
      f.name,
      f.folder,
      Math.round((f.durationSec || 0) * 1000) / 1000,
      f.frames || 0,
      Math.round(fileCost(f, p.rate)),
      f.done ? 'انجام شد' : 'باقی‌مانده',
      f.doneAt ? lat(fmtDate(f.doneAt)) : '',
      f.doneAt ? lat(fmtTime(f.doneAt)) : '',
      f.note || '',
    ]),
    [
      'جمع کل',
      `${m.nFiles} فایل`,
      '',
      Math.round(m.totalSec * 1000) / 1000,
      m.totalFrames,
      Math.round(m.totalCost),
      `${m.doneFiles} / ${m.nFiles} انجام‌شده`,
      '',
      '',
      '',
    ],
    [],
    ['مجموع زمان (ثانیه)', Math.round(m.totalSec * 100) / 100],
    ['انجام‌شده (ثانیه)', Math.round(m.doneSec * 100) / 100],
    ['باقی‌مانده (ثانیه)', Math.round(m.remainSec * 100) / 100],
    ['مجموع فریم', m.totalFrames],
    ['فریم انجام‌شده', m.doneFrames],
    ['فریم باقی‌مانده', m.remainFrames],
    ['مبلغ کل (تومان)', Math.round(m.totalCost)],
    ['درآمد کسب‌شده (تومان)', Math.round(m.earned)],
    ['درآمد باقی‌مانده (تومان)', Math.round(m.remainCost)],
    ['دریافت‌شده (تومان)', Math.round(m.received)],
  ];
  return api.exportFile({
    defaultName: `${p.name.replace(/[\\/:*?"<>|]/g, '_')}.csv`,
    content: toCsv(rows),
    filters: [{ name: 'CSV (Excel)', extensions: ['csv'] }],
  });
}

export async function exportAllCsv(projects) {
  const o = overall(projects);
  const rows = [
    ['پروژه', 'کارفرما', 'نرخ/دقیقه', 'تعداد فایل', 'فایل انجام‌شده', 'مجموع ثانیه', 'ثانیه انجام‌شده', 'ثانیه باقی‌مانده', 'مجموع فریم', 'فریم انجام‌شده', 'فریم باقی‌مانده', 'مبلغ کل', 'درآمد کسب‌شده', 'درآمد باقی‌مانده', 'دریافت‌شده', 'طلب', 'شروع', 'پایان', 'مهلت'],
    ...projects.map((p) => {
      const m = metrics(p);
      return [
        p.name, p.client, p.rate, m.nFiles, m.doneFiles,
        Math.round(m.totalSec * 100) / 100, Math.round(m.doneSec * 100) / 100, Math.round(m.remainSec * 100) / 100,
        m.totalFrames, m.doneFrames, m.remainFrames,
        Math.round(m.totalCost), Math.round(m.earned), Math.round(m.remainCost), Math.round(m.received), Math.round(m.outstanding),
        lat(fmtDate(p.createdAt)), p.finishedAt ? lat(fmtDate(p.finishedAt)) : '', p.deadline ? lat(fmtDate(p.deadline)) : '',
      ];
    }),
    [
      'جمع کل',
      '',
      '',
      o.nFiles,
      o.doneFiles,
      Math.round(o.totalSec * 100) / 100,
      Math.round(o.doneSec * 100) / 100,
      Math.round(o.remainSec * 100) / 100,
      o.totalFrames,
      o.doneFrames,
      o.remainFrames,
      Math.round(o.totalCost),
      Math.round(o.earned),
      Math.round(o.remainCost),
      Math.round(o.received),
      Math.round(o.outstanding),
      '',
      '',
      '',
    ],
  ];
  return api.exportFile({
    defaultName: 'roto-report.csv',
    content: toCsv(rows),
    filters: [{ name: 'CSV (Excel)', extensions: ['csv'] }],
  });
}
