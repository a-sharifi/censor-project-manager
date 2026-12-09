// Dev-only demo data for previewing the UI in a browser: http://127.0.0.1:5173/?demo=1
import { uid } from './calc.js';

function rng(seed) {
  let s = seed;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

export function makeDemo() {
  const rnd = rng(7);
  const now = Date.now();
  const day = 86400000;
  const mk = (name, rate, client, n, createdDaysAgo, doneRatio, deadlineIn, opts = {}) => {
    const created = now - createdDaysAgo * day;
    const files = Array.from({ length: n }, (_, i) => {
      const durationSec = Math.round((0.6 + rnd() * rnd() * 14) * 1000) / 1000;
      return {
        id: uid(),
        name: `${i + 1}${rnd() > 0.8 ? '-' + (1 + Math.floor(rnd() * 3)) : ''}.mp4`,
        folder: '',
        size: Math.round(300000 + rnd() * 3e6),
        durationSec,
        fps: 23.98,
        frames: Math.round(durationSec * 23.976),
        done: false,
        doneAt: null,
        note: '',
      };
    });
    const doneN = Math.round(n * doneRatio);
    for (let i = 0; i < doneN; i += 1) {
      const span = (opts.finishedDaysAgo != null ? created - (now - opts.finishedDaysAgo * day) : now - created) * -1;
      const t = created + (Math.abs(span) * (i + 1)) / doneN - rnd() * day * 0.4;
      const d = new Date(Math.min(t, now - 60000));
      d.setHours(9 + Math.floor(rnd() * 12), Math.floor(rnd() * 60));
      files[i].done = true;
      files[i].doneAt = d.toISOString();
    }
    const last = files.filter((f) => f.done).reduce((m, f) => (f.doneAt > m ? f.doneAt : m), '');
    return {
      id: uid(),
      name,
      rate,
      client,
      notes: '',
      source: `${name}.rar`,
      createdAt: new Date(created).toISOString(),
      finishedAt: doneN === n ? last : null,
      deadline: deadlineIn != null ? new Date(now + deadlineIn * day).toISOString() : null,
      payments: opts.paid ? [{ id: uid(), amount: opts.paid, date: new Date(now - 10 * day).toISOString(), note: 'کارت به کارت' }] : [],
      files,
    };
  };
  return {
    version: 1,
    settings: {
      theme: 'dark',
      digits: 'fa',
      defaultRate: 45000,
      dailyGoalSec: 60,
      bizName: 'سارا محمدی · تدوین و روتو',
      bizPhone: '۰۹۱۲ ۱۲۳ ۴۵۶۷',
      bizPayInfo: 'شماره کارت: ۶۰۳۷-۹۹۷۱-۲۳۴۵-۶۷۸۹\nبه نام: سارا محمدی',
      invoiceNote: 'از اعتماد شما سپاسگزاریم.',
      invoiceSeq: 1,
    },
    invoices: [],
    projects: [
      mk('From Lost Heiress to Royal Highness roto 323s', 52000, 'استودیو آرمان', 83, 6, 0.42, 5, { paid: 120000 }),
      mk('The Moon Remembers roto 540s', 48000, 'استودیو آرمان', 120, 40, 1, null, { finishedDaysAgo: 12, paid: 430000 }),
      mk('Crown of Ashes roto 410s', 60000, 'پارس فیلم', 96, 78, 1, null, { finishedDaysAgo: 41, paid: 410000 }),
      mk('My Billionaire Wife roto 275s', 45000, '', 64, 20, 0.7, -2),
      mk('Secret Heir roto 190s', 55000, 'پارس فیلم', 40, 2, 0, 12),
      mk('Winter Rose roto 620s', 42000, 'دنیای تصویر', 140, 120, 1, null, { finishedDaysAgo: 75, paid: 435000 }),
    ],
  };
}
