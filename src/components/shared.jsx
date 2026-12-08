import React from 'react';
import { Badge, Icon, Progress } from './ui.jsx';
import { hueOf, num, relDays, fmtDate } from '../lib/format.js';
import { daysBetween } from '../lib/jalali.js';

export function ProjectAvatar({ name, size = 40 }) {
  const h = hueOf(name);
  const letter = (name || '?').trim().charAt(0).toUpperCase();
  return (
    <span
      className="avatar"
      style={{
        width: size,
        height: size,
        fontSize: size * 0.42,
        background: `linear-gradient(135deg, hsl(${h} 85% 62%), hsl(${(h + 50) % 360} 85% 52%))`,
      }}
    >
      {letter}
    </span>
  );
}

export function StatusBadge({ m }) {
  if (m.isDone) return <Badge tone="green" icon="check">تمام‌شده</Badge>;
  if (m.doneFiles > 0) return <Badge tone="violet" icon="hourglass">در حال انجام</Badge>;
  return <Badge tone="neutral" icon="clock">شروع نشده</Badge>;
}

export function DeadlineBadge({ project, m }) {
  if (!project.deadline) return null;
  if (m.isDone) return null;
  const d = daysBetween(new Date(), new Date(project.deadline));
  const tone = d < 0 ? 'red' : d <= 2 ? 'amber' : 'neutral';
  return (
    <Badge tone={tone} icon="calendar">
      مهلت: {fmtDate(project.deadline)} ({relDays(d)})
    </Badge>
  );
}

export function ProjectProgress({ p, m, height = 8 }) {
  const h = hueOf(p.name);
  return (
    <div className="pp">
      <Progress value={m.progress} hue={h} height={height} />
      <span className="pp-num">{num(m.progress * 100, 0)}٪</span>
    </div>
  );
}

export { Icon };
