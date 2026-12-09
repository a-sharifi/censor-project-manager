import { metrics, fileCost } from './calc.js';
import { addDays, dayKey, daysBetween, monthIndex, startOfDay, weekdayIndex, MONTHS, toJ } from './jalali.js';

export const RANGES = [
  { key: '7', label: '۷ روز اخیر', days: 7 },
  { key: '30', label: '۳۰ روز اخیر', days: 30 },
  { key: '90', label: '۹۰ روز اخیر', days: 90 },
  { key: '365', label: 'یک سال اخیر', days: 365 },
  { key: 'all', label: 'همه زمان‌ها', days: null },
];

export function collectEvents(projects) {
  const ev = [];
  for (const p of projects) {
    for (const f of p.files) {
      if (f.done && f.doneAt) {
        const t = new Date(f.doneAt);
        ev.push({
          t,
          day: dayKey(t),
          sec: f.durationSec || 0,
          frames: f.frames || 0,
          cost: fileCost(f, p.rate),
          projectId: p.id,
          projectName: p.name,
          fileId: f.id,
          fileName: f.name,
        });
      }
    }
  }
  ev.sort((a, b) => a.t - b.t);
  return ev;
}

function streaks(dayKeys, today) {
  const set = new Set(dayKeys);
  let longest = 0;
  let run = 0;
  const sorted = [...set].sort();
  let prev = null;
  for (const k of sorted) {
    const d = new Date(`${k}T12:00:00`);
    if (prev && daysBetween(prev, d) === 1) run += 1;
    else run = 1;
    longest = Math.max(longest, run);
    prev = d;
  }
  // current streak ends today or yesterday
  let cur = 0;
  let cursor = startOfDay(today);
  if (!set.has(dayKey(cursor))) cursor = addDays(cursor, -1);
  while (set.has(dayKey(cursor))) {
    cur += 1;
    cursor = addDays(cursor, -1);
  }
  return { longest, current: cur };
}

export function buildStats(projects, rangeKey = '30', now = new Date(), workSessions = []) {
  const today = startOfDay(now);
  const events = collectEvents(projects);
  const range = RANGES.find((r) => r.key === rangeKey) || RANGES[1];

  let start;
  if (range.days) start = addDays(today, -(range.days - 1));
  else start = events.length ? startOfDay(events[0].t) : addDays(today, -29);
  if (!range.days && daysBetween(start, today) > 400) start = addDays(today, -400);
  const nDays = daysBetween(start, today) + 1;

  /* ----- daily series within range ----- */
  const byDay = new Map();
  for (const e of events) {
    const o = byDay.get(e.day) || { sec: 0, frames: 0, cost: 0, files: 0 };
    o.sec += e.sec;
    o.frames += e.frames;
    o.cost += e.cost;
    o.files += 1;
    byDay.set(e.day, o);
  }
  const daily = [];
  for (let i = 0; i < nDays; i += 1) {
    const d = addDays(start, i);
    const o = byDay.get(dayKey(d)) || { sec: 0, frames: 0, cost: 0, files: 0 };
    daily.push({ date: d, ...o });
  }
  let cum = 0;
  let cumSec = 0;
  const cumulative = daily.map((d) => {
    cum += d.cost;
    cumSec += d.sec;
    return { date: d.date, cost: cum, sec: cumSec };
  });

  const inRange = events.filter((e) => e.t >= start);
  const kpi = {
    earned: inRange.reduce((s, e) => s + e.cost, 0),
    sec: inRange.reduce((s, e) => s + e.sec, 0),
    frames: inRange.reduce((s, e) => s + e.frames, 0),
    files: inRange.length,
    activeDays: daily.filter((d) => d.files > 0).length,
    nDays,
  };
  kpi.avgPerActiveDay = kpi.activeDays ? kpi.sec / kpi.activeDays : 0;
  kpi.avgPerDay = kpi.sec / nDays;
  kpi.avgEarnPerActiveDay = kpi.activeDays ? kpi.earned / kpi.activeDays : 0;
  kpi.bestDay = daily.reduce((b, d) => (d.sec > (b?.sec || 0) ? d : b), null);
  kpi.bestEarnDay = daily.reduce((b, d) => (d.cost > (b?.cost || 0) ? d : b), null);

  // previous period for trend comparison
  let prev = null;
  if (range.days) {
    const pStart = addDays(start, -range.days);
    const pe = events.filter((e) => e.t >= pStart && e.t < start);
    prev = { earned: pe.reduce((s, e) => s + e.cost, 0), sec: pe.reduce((s, e) => s + e.sec, 0), frames: pe.reduce((s, e) => s + e.frames, 0), files: pe.length };
  }

  /* ----- monthly (last 12 Jalali months, always) ----- */
  const curMonth = monthIndex(now);
  const monthly = [];
  for (let i = 11; i >= 0; i -= 1) monthly.push({ idx: curMonth - i, sec: 0, frames: 0, cost: 0, files: 0, addedSec: 0, addedProjects: 0, addedValue: 0 });
  const mMap = new Map(monthly.map((m) => [m.idx, m]));
  for (const e of events) {
    const m = mMap.get(monthIndex(e.t));
    if (m) {
      m.sec += e.sec;
      m.frames += e.frames;
      m.cost += e.cost;
      m.files += 1;
    }
  }
  for (const p of projects) {
    const m = mMap.get(monthIndex(new Date(p.createdAt)));
    if (m) {
      const pm = metrics(p);
      m.addedSec += pm.totalSec;
      m.addedProjects += 1;
      m.addedValue += pm.totalCost;
    }
  }

  /* ----- weekday / hour distribution (within range) ----- */
  const weekday = Array.from({ length: 7 }, () => ({ sec: 0, cost: 0, files: 0 }));
  const hour = Array.from({ length: 24 }, () => ({ sec: 0, cost: 0, files: 0 }));
  for (const e of inRange) {
    const w = weekday[weekdayIndex(e.t)];
    w.sec += e.sec;
    w.cost += e.cost;
    w.files += 1;
    const h = hour[e.t.getHours()];
    h.sec += e.sec;
    h.cost += e.cost;
    h.files += 1;
  }

  /* ----- heatmap: last 27 weeks, Saturday-first columns ----- */
  const WEEKS = 27;
  const lastColStart = addDays(today, -weekdayIndex(today));
  const heat = [];
  let heatMax = 0;
  for (let w = WEEKS - 1; w >= 0; w -= 1) {
    const col = [];
    for (let d = 0; d < 7; d += 1) {
      const date = addDays(lastColStart, -w * 7 + d);
      const future = date > today;
      const o = byDay.get(dayKey(date));
      const s = o ? o.sec : 0;
      if (s > heatMax) heatMax = s;
      col.push({ date, sec: s, frames: o ? o.frames : 0, cost: o ? o.cost : 0, files: o ? o.files : 0, future });
    }
    heat.push(col);
  }

  /* ----- per-project rows ----- */
  const recentWindow = 14;
  const rows = projects.map((p) => {
    const m = metrics(p);
    const created = new Date(p.createdAt);
    const finished = p.finishedAt ? new Date(p.finishedAt) : null;
    const end = finished || now;
    const daysOpen = Math.max(1, daysBetween(created, end) + 1);
    const recentStart = addDays(today, -(recentWindow - 1));
    let recentSec = 0;
    for (const f of p.files) if (f.done && f.doneAt && new Date(f.doneAt) >= recentStart) recentSec += f.durationSec || 0;
    const pace = m.doneSec / daysOpen; // sec/day over lifetime
    const recentPace = recentSec / recentWindow;
    const usePace = recentPace > 0 ? recentPace : pace;
    const etaDays = !m.isDone && m.remainSec > 0 && usePace > 0 ? Math.ceil(m.remainSec / usePace) : null;
    const workSec = workSessions.reduce((s, w) => (w.projectId === p.id ? s + (w.durationSec || 0) : s), 0);
    const hourlyIncome = workSec > 0 && m.earned > 0 ? m.earned / (workSec / 3600) : 0;
    const secPerHour = workSec > 0 && m.doneSec > 0 ? m.doneSec / (workSec / 3600) : 0;
    return {
      p,
      m,
      daysOpen,
      daysToFinish: finished ? Math.max(1, daysBetween(created, finished) + 1) : null,
      pace,
      recentPace,
      etaDays,
      etaDate: etaDays != null ? addDays(today, etaDays) : null,
      deadlineDays: p.deadline && !m.isDone ? daysBetween(today, new Date(p.deadline)) : null,
      ratePerMin: p.rate || 0,
      workSec,
      hourlyIncome,
      secPerHour,
    };
  });

  const finishedRows = rows.filter((r) => r.daysToFinish != null && r.m.isDone);
  const completion = {
    count: finishedRows.length,
    avgDays: finishedRows.length ? finishedRows.reduce((s, r) => s + r.daysToFinish, 0) / finishedRows.length : 0,
    fastest: finishedRows.reduce((b, r) => (!b || r.daysToFinish < b.daysToFinish ? r : b), null),
    slowest: finishedRows.reduce((b, r) => (!b || r.daysToFinish > b.daysToFinish ? r : b), null),
    avgSecPerDay: finishedRows.length
      ? finishedRows.reduce((s, r) => s + r.m.totalSec / r.daysToFinish, 0) / finishedRows.length
      : 0,
  };

  /* ----- clips ----- */
  const allFiles = [];
  for (const p of projects) for (const f of p.files) allFiles.push({ f, p });
  const lens = allFiles.map((x) => x.f.durationSec || 0).filter((x) => x > 0);
  const BUCKETS = [
    { label: 'زیر ۲ ثانیه', max: 2 },
    { label: '۲ تا ۵', max: 5 },
    { label: '۵ تا ۱۰', max: 10 },
    { label: '۱۰ تا ۲۰', max: 20 },
    { label: '۲۰ تا ۶۰', max: 60 },
    { label: 'بیش از ۱ دقیقه', max: Infinity },
  ].map((b) => ({ ...b, count: 0, sec: 0, doneCount: 0 }));
  for (const { f } of allFiles) {
    const d = f.durationSec || 0;
    const b = BUCKETS.find((x) => d < x.max);
    b.count += 1;
    b.sec += d;
    if (f.done) b.doneCount += 1;
  }
  const longest = allFiles.reduce((b, x) => (!b || x.f.durationSec > b.f.durationSec ? x : b), null);
  const shortest = allFiles.filter((x) => x.f.durationSec > 0).reduce((b, x) => (!b || x.f.durationSec < b.f.durationSec ? x : b), null);
  const clips = {
    count: allFiles.length,
    avg: lens.length ? lens.reduce((a, b) => a + b, 0) / lens.length : 0,
    longest,
    shortest,
    buckets: BUCKETS,
  };

  /* ----- finance ----- */
  const ms = rows.map((r) => r.m);
  const sum = (k) => ms.reduce((s, m) => s + m[k], 0);
  const totalSec = sum('totalSec');
  const totalCost = sum('totalCost');
  const finance = {
    totalCost,
    earned: sum('earned'),
    remainCost: sum('remainCost'),
    received: sum('received'),
    outstanding: sum('outstanding'),
    avgRate: projects.length ? projects.reduce((s, p) => s + (p.rate || 0), 0) / projects.length : 0,
    weightedRate: totalSec > 0 ? totalCost / (totalSec / 60) : 0,
    minRate: projects.length ? Math.min(...projects.map((p) => p.rate || 0)) : 0,
    maxRate: projects.length ? Math.max(...projects.map((p) => p.rate || 0)) : 0,
    avgProjectValue: projects.length ? totalCost / projects.length : 0,
  };

  const allDays = [...byDay.keys()];
  const st = streaks(allDays, now);
  const allBest = [...byDay.entries()].reduce((b, [k, v]) => (v.sec > (b?.sec || 0) ? { day: k, ...v } : b), null);

  // all-time totals + average pace
  const firstEvent = events[0]?.t || null;
  const activeSpan = firstEvent ? daysBetween(firstEvent, today) + 1 : 0;
  const allTime = {
    events: events.length,
    sec: events.reduce((s, e) => s + e.sec, 0),
    frames: events.reduce((s, e) => s + e.frames, 0),
    earned: events.reduce((s, e) => s + e.cost, 0),
    activeDays: allDays.length,
    span: activeSpan,
    firstEvent,
    bestDay: allBest,
    streak: st,
  };
  allTime.avgSecPerCalendarDay = activeSpan ? allTime.sec / activeSpan : 0;
  allTime.avgEarnPerCalendarDay = activeSpan ? allTime.earned / activeSpan : 0;

  // forecast: remaining value / earning pace
  const remainSec = ms.reduce((s, m) => s + m.remainSec, 0);
  const last30 = events.filter((e) => e.t >= addDays(today, -29));
  const pace30 = last30.reduce((s, e) => s + e.sec, 0) / 30;
  const forecast = {
    remainSec,
    pace30,
    days: pace30 > 0 ? Math.ceil(remainSec / pace30) : null,
    date: pace30 > 0 ? addDays(today, Math.ceil(remainSec / pace30)) : null,
  };

  // recent
  const recent = [...events].reverse().slice(0, 12);
  const todayKey = dayKey(today);
  const todayAgg = byDay.get(todayKey) || { sec: 0, frames: 0, cost: 0, files: 0 };
  const intake = monthly;

  /* ----- work time & effective hourly income ----- */
  const timedRows = rows.filter((r) => r.workSec > 0);
  const totalWorkSec = workSessions.reduce((s, w) => s + (w.durationSec || 0), 0);
  const timedWorkSec = timedRows.reduce((s, r) => s + r.workSec, 0);
  const timedEarned = timedRows.reduce((s, r) => s + r.m.earned, 0);
  const timedDoneSec = timedRows.reduce((s, r) => s + r.m.doneSec, 0);
  const productivity = {
    sessions: workSessions.length,
    totalWorkSec,
    avgHourlyIncome: timedWorkSec > 0 ? timedEarned / (timedWorkSec / 3600) : 0,
    avgSecPerHour: timedWorkSec > 0 ? timedDoneSec / (timedWorkSec / 3600) : 0,
    timedRows: [...timedRows].sort((a, b) => b.hourlyIncome - a.hourlyIncome),
  };

  return {
    range,
    start,
    daily,
    cumulative,
    kpi,
    prev,
    monthly,
    weekday,
    hour,
    heat: { cols: heat, max: heatMax },
    rows,
    completion,
    clips,
    finance,
    allTime,
    forecast,
    recent,
    today: todayAgg,
    intake,
    productivity,
    monthLabel: (idx) => {
      const jm = (idx % 12) + 1;
      return MONTHS[jm - 1];
    },
    jy: toJ(now).jy,
  };
}
