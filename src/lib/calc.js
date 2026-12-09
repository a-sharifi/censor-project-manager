/** Core money / time calculations. cost = seconds / 60 * rate(Toman per minute) */

export const fileCost = (f, rate) => Math.round(((f.durationSec || 0) / 60) * (rate || 0));

export function metrics(p) {
  let totalSec = 0;
  let doneSec = 0;
  let totalCost = 0;
  let earned = 0;
  let totalFrames = 0;
  let doneFrames = 0;
  let doneFiles = 0;
  let lastDoneAt = null;
  let firstDoneAt = null;
  for (const f of p.files) {
    totalSec += f.durationSec || 0;
    totalFrames += f.frames || 0;
    const c = fileCost(f, p.rate);
    totalCost += c;
    if (f.done) {
      earned += c;
      doneSec += f.durationSec || 0;
      doneFrames += f.frames || 0;
      doneFiles += 1;
      if (f.doneAt) {
        const t = new Date(f.doneAt).getTime();
        if (lastDoneAt == null || t > lastDoneAt) lastDoneAt = t;
        if (firstDoneAt == null || t < firstDoneAt) firstDoneAt = t;
      }
    }
  }
  const remainSec = Math.max(0, totalSec - doneSec);
  const remainFrames = Math.max(0, totalFrames - doneFrames);
  const remainCost = Math.max(0, totalCost - earned);
  const received = (p.payments || []).reduce((s, x) => s + (x.amount || 0), 0);
  const nFiles = p.files.length;
  const isDone = nFiles > 0 && doneFiles === nFiles;
  return {
    totalSec,
    doneSec,
    remainSec,
    totalFrames,
    doneFrames,
    remainFrames,
    totalCost,
    earned,
    remainCost,
    received,
    outstanding: earned - received, // earned but not paid yet (negative = advance)
    nFiles,
    doneFiles,
    remainFiles: nFiles - doneFiles,
    progress: totalSec > 0 ? doneSec / totalSec : nFiles ? doneFiles / nFiles : 0,
    isDone,
    status: isDone ? 'done' : doneFiles > 0 ? 'active' : 'new',
    lastDoneAt,
    firstDoneAt,
  };
}

export function overall(projects) {
  const o = {
    projects: projects.length,
    activeProjects: 0,
    doneProjects: 0,
    totalSec: 0,
    doneSec: 0,
    remainSec: 0,
    totalFrames: 0,
    doneFrames: 0,
    remainFrames: 0,
    totalCost: 0,
    earned: 0,
    remainCost: 0,
    received: 0,
    outstanding: 0,
    nFiles: 0,
    doneFiles: 0,
    remainFiles: 0,
  };
  for (const p of projects) {
    const m = metrics(p);
    o.totalSec += m.totalSec;
    o.doneSec += m.doneSec;
    o.remainSec += m.remainSec;
    o.totalFrames += m.totalFrames;
    o.doneFrames += m.doneFrames;
    o.remainFrames += m.remainFrames;
    o.totalCost += m.totalCost;
    o.earned += m.earned;
    o.remainCost += m.remainCost;
    o.received += m.received;
    o.outstanding += m.outstanding;
    o.nFiles += m.nFiles;
    o.doneFiles += m.doneFiles;
    o.remainFiles += m.remainFiles;
    if (m.isDone) o.doneProjects += 1;
    else o.activeProjects += 1;
  }
  o.progress = o.totalSec > 0 ? o.doneSec / o.totalSec : 0;
  return o;
}

export const uid = () =>
  (globalThis.crypto?.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`);
