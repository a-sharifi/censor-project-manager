import React, { useEffect, useMemo, useRef, useState } from 'react';
import { num, fmtWeekday, fmtDateLong } from '../lib/format.js';
import { WEEKDAYS, toJ, MONTHS } from '../lib/jalali.js';

export function useWidth() {
  const ref = useRef(null);
  const [w, setW] = useState(600);
  useEffect(() => {
    if (!ref.current) return undefined;
    const ro = new ResizeObserver(([e]) => setW(Math.max(120, Math.floor(e.contentRect.width))));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

function niceMax(v) {
  if (v <= 0) return 1;
  const e = 10 ** Math.floor(Math.log10(v));
  const f = v / e;
  const n = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
  return n * e;
}

export const compactAxis = (v) => {
  if (v >= 1e9) return `${num(v / 1e9, 1)}G`;
  if (v >= 1e6) return `${num(v / 1e6, 1)}M`;
  if (v >= 1e3) return `${num(v / 1e3, 1)}K`;
  return num(v, v < 10 && v % 1 ? 1 : 0);
};

function Tip({ x, w, children, top = 6 }) {
  const left = Math.min(Math.max(x, 70), w - 70);
  return (
    <div className="chart-tip" style={{ left, top }}>
      {children}
    </div>
  );
}

/* ------------------------------------------------------------ Bar chart */
/**
 * data: [{label, fullLabel?, value, tip?}]
 * Oldest first → drawn right-to-left (RTL timeline).
 */
export function BarChart({ data, height = 230, hue = 262, fmt = compactAxis, tipFmt, labelEvery = 1, unitLabel }) {
  const [ref, W] = useWidth();
  const [hover, setHover] = useState(null);
  const padR = 44;
  const padL = 8;
  const padT = 14;
  const padB = 28;
  const iw = W - padR - padL;
  const ih = height - padT - padB;
  const max = niceMax(Math.max(0, ...data.map((d) => d.value)));
  const n = data.length || 1;
  const band = iw / n;
  const bw = Math.max(3, Math.min(34, band * 0.62));
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * max);
  const gid = useMemo(() => `bg${Math.random().toString(36).slice(2, 7)}`, []);
  const xOf = (i) => padL + (n - 1 - i) * band + band / 2;

  return (
    <div className="chart" ref={ref} style={{ height }} onMouseLeave={() => setHover(null)}>
      <svg width={W} height={height} style={{ direction: 'ltr' }}>
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={`hsl(${hue} 90% 68%)`} />
            <stop offset="100%" stopColor={`hsl(${(hue + 40) % 360} 85% 55%)`} />
          </linearGradient>
        </defs>
        {ticks.map((t, i) => {
          const y = padT + ih - (t / max) * ih;
          return (
            <g key={i}>
              <line x1={padL} x2={W - padR} y1={y} y2={y} className="grid-line" />
              <text x={W - 4} y={y + 4} textAnchor="end" className="axis-text">
                {fmt(t)}
              </text>
            </g>
          );
        })}
        {data.map((d, i) => {
          const h = (d.value / max) * ih;
          const x = xOf(i);
          return (
            <g key={i} onMouseEnter={() => setHover(i)}>
              <rect x={x - band / 2} y={padT} width={band} height={ih + padB} fill="transparent" />
              <rect
                x={x - bw / 2}
                y={padT + ih - h}
                width={bw}
                height={Math.max(h, d.value > 0 ? 2 : 0)}
                rx={Math.min(6, bw / 2)}
                fill={`url(#${gid})`}
                opacity={hover == null || hover === i ? 1 : 0.45}
                style={{ transition: 'opacity .15s' }}
              />
              {i % labelEvery === 0 && (
                <text x={x} y={height - 8} textAnchor="middle" className="axis-text">
                  {d.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      {hover != null && data[hover] && (
        <Tip x={xOf(hover)} w={W}>
          <b>{data[hover].fullLabel || data[hover].label}</b>
          <span>{data[hover].tip ?? `${(tipFmt || fmt)(data[hover].value)}${unitLabel ? ' ' + unitLabel : ''}`}</span>
        </Tip>
      )}
    </div>
  );
}

/* ------------------------------------------------------------ Area chart */
export function AreaChart({ data, height = 240, hue = 262, fmt = compactAxis, tipFmt, labelEvery, unitLabel, labelOf }) {
  const [ref, W] = useWidth();
  const [hover, setHover] = useState(null);
  const padR = 44;
  const padL = 10;
  const padT = 14;
  const padB = 28;
  const iw = W - padR - padL;
  const ih = height - padT - padB;
  const n = data.length;
  const max = niceMax(Math.max(0, ...data.map((d) => d.value)));
  const x = (i) => padL + (n <= 1 ? iw / 2 : ((n - 1 - i) / (n - 1)) * iw);
  const y = (v) => padT + ih - (v / max) * ih;
  const gid = useMemo(() => `ag${Math.random().toString(36).slice(2, 7)}`, []);
  const every = labelEvery || Math.max(1, Math.ceil(n / Math.max(2, Math.floor(iw / 70))));

  const pts = data.map((d, i) => [x(i), y(d.value)]);
  const path = (() => {
    if (!pts.length) return '';
    const p = pts;
    let d = `M ${p[0][0]} ${p[0][1]}`;
    const clamp = (v) => Math.min(padT + ih, Math.max(padT, v));
    for (let i = 0; i < p.length - 1; i += 1) {
      const p0 = p[i - 1] || p[i];
      const p1 = p[i];
      const p2 = p[i + 1];
      const p3 = p[i + 2] || p2;
      const t = 0.18;
      const c1 = [p1[0] + (p2[0] - p0[0]) * t, p1[1] + (p2[1] - p0[1]) * t];
      const c2 = [p2[0] - (p3[0] - p1[0]) * t, p2[1] - (p3[1] - p1[1]) * t];
      d += ` C ${c1[0]} ${clamp(c1[1])}, ${c2[0]} ${clamp(c2[1])}, ${p2[0]} ${p2[1]}`;
    }
    return d;
  })();
  const area = pts.length ? `${path} L ${pts[pts.length - 1][0]} ${padT + ih} L ${pts[0][0]} ${padT + ih} Z` : '';
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * max);

  const onMove = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - r.left;
    const i = Math.round(n <= 1 ? 0 : n - 1 - ((px - padL) / iw) * (n - 1));
    setHover(Math.max(0, Math.min(n - 1, i)));
  };

  return (
    <div className="chart" ref={ref} style={{ height }} onMouseLeave={() => setHover(null)}>
      <svg width={W} height={height} style={{ direction: 'ltr' }} onMouseMove={onMove}>
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={`hsl(${hue} 90% 66%)`} stopOpacity="0.55" />
            <stop offset="100%" stopColor={`hsl(${hue} 90% 66%)`} stopOpacity="0" />
          </linearGradient>
          <linearGradient id={`${gid}s`} x1="1" y1="0" x2="0" y2="0">
            <stop offset="0%" stopColor={`hsl(${(hue + 40) % 360} 90% 62%)`} />
            <stop offset="100%" stopColor={`hsl(${hue} 90% 68%)`} />
          </linearGradient>
        </defs>
        {ticks.map((t, i) => (
          <g key={i}>
            <line x1={padL} x2={W - padR} y1={y(t)} y2={y(t)} className="grid-line" />
            <text x={W - 4} y={y(t) + 4} textAnchor="end" className="axis-text">
              {fmt(t)}
            </text>
          </g>
        ))}
        {area && <path d={area} fill={`url(#${gid})`} />}
        {path && <path d={path} fill="none" stroke={`url(#${gid}s)`} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />}
        {data.map((d, i) =>
          i % every === 0 ? (
            <text key={i} x={x(i)} y={height - 8} textAnchor="middle" className="axis-text">
              {labelOf ? labelOf(d, i) : d.label}
            </text>
          ) : null,
        )}
        {hover != null && data[hover] && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={padT} y2={padT + ih} className="cross" />
            <circle cx={x(hover)} cy={y(data[hover].value)} r="5" fill={`hsl(${hue} 90% 70%)`} stroke="var(--bg2)" strokeWidth="2.5" />
          </g>
        )}
      </svg>
      {hover != null && data[hover] && (
        <Tip x={x(hover)} w={W}>
          <b>{data[hover].fullLabel || data[hover].label}</b>
          <span>{data[hover].tip ?? `${(tipFmt || fmt)(data[hover].value)}${unitLabel ? ' ' + unitLabel : ''}`}</span>
        </Tip>
      )}
    </div>
  );
}

/* ------------------------------------------------------------ Donut */
export function Donut({ segments, size = 190, thickness = 22, children }) {
  const total = segments.reduce((s, x) => s + x.value, 0);
  const r = (size - thickness) / 2;
  const c = 2 * Math.PI * r;
  const [hover, setHover] = useState(null);
  let acc = 0;
  return (
    <div className="donut" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" className="ring-track" strokeWidth={thickness} />
        {total > 0 &&
          segments.map((s, i) => {
            const len = (s.value / total) * c;
            const gap = segments.length > 1 && len > 3 ? 2.5 : 0;
            const el = (
              <circle
                key={i}
                cx={size / 2}
                cy={size / 2}
                r={r}
                fill="none"
                stroke={s.color}
                strokeWidth={hover === i ? thickness + 4 : thickness}
                strokeDasharray={`${Math.max(0, len - gap)} ${c}`}
                strokeDashoffset={-acc}
                transform={`rotate(-90 ${size / 2} ${size / 2})`}
                style={{ transition: 'stroke-width .15s' }}
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
              />
            );
            acc += len;
            return el;
          })}
      </svg>
      <div className="donut-center">
        {hover != null && segments[hover] ? (
          <>
            <small>{segments[hover].label}</small>
            <b>{segments[hover].display ?? num(segments[hover].value)}</b>
            <small>{num((segments[hover].value / total) * 100, 1)}٪</small>
          </>
        ) : (
          children
        )}
      </div>
    </div>
  );
}

export const PALETTE = [
  'hsl(262 90% 68%)',
  'hsl(190 90% 55%)',
  'hsl(152 70% 52%)',
  'hsl(36 95% 60%)',
  'hsl(330 85% 66%)',
  'hsl(212 90% 62%)',
  'hsl(8 85% 64%)',
  'hsl(80 65% 52%)',
  'hsl(290 70% 62%)',
  'hsl(172 70% 48%)',
];

/* ------------------------------------------------------------ Heatmap */
export function Heatmap({ cols, max, fmtTip }) {
  const [tip, setTip] = useState(null);
  const level = (s) => {
    if (s <= 0 || max <= 0) return 0;
    const r = s / max;
    return r > 0.75 ? 4 : r > 0.5 ? 3 : r > 0.25 ? 2 : 1;
  };
  const labels = cols.map((col, i) => {
    const d = col[0].date;
    const prev = i > 0 ? cols[i - 1][0].date : null;
    const jm = toJ(d).jm;
    return !prev || toJ(prev).jm !== jm ? MONTHS[jm - 1] : '';
  });
  return (
    <div className="heat-wrap" onMouseLeave={() => setTip(null)}>
      <div className="heat">
        <div className="heat-days">
          {WEEKDAYS.map((w, i) => (
            <span key={w}>{i % 2 === 0 ? w : ''}</span>
          ))}
        </div>
        <div className="heat-cols">
          {cols.map((col, ci) => (
            <div className="heat-col" key={ci}>
              <span className="heat-month">{labels[ci]}</span>
              {col.map((c, ri) => (
                <i
                  key={ri}
                  className={`heat-cell l${c.future ? 'x' : level(c.sec)}`}
                  onMouseEnter={(e) => {
                    const r = e.currentTarget.getBoundingClientRect();
                    const pr = e.currentTarget.closest('.heat-wrap').getBoundingClientRect();
                    setTip({ c, x: r.left - pr.left + r.width / 2, y: r.top - pr.top });
                  }}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
      <div className="heat-legend">
        <span>کم</span>
        {[0, 1, 2, 3, 4].map((l) => (
          <i key={l} className={`heat-cell l${l}`} />
        ))}
        <span>زیاد</span>
      </div>
      {tip && (
        <div className="chart-tip" style={{ left: tip.x, top: tip.y - 8, transform: 'translate(-50%,-100%)' }}>
          <b>
            {fmtWeekday(tip.c.date)} {fmtDateLong(tip.c.date)}
          </b>
          <span>{fmtTip(tip.c)}</span>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------ Horizontal bars (html) */
export function HBars({ items, fmt = (v) => num(v), hue }) {
  const max = Math.max(1e-9, ...items.map((i) => i.value));
  return (
    <div className="hbars">
      {items.map((it, i) => (
        <div className="hbar" key={i}>
          <div className="hbar-top">
            <span className="hbar-label">{it.label}</span>
            <span className="hbar-val">{it.display ?? fmt(it.value)}</span>
          </div>
          <div className="hbar-track">
            <div className="hbar-fill" style={{ width: `${(it.value / max) * 100}%`, '--h': it.hue ?? hue ?? 262 }} />
          </div>
          {it.sub && <div className="hbar-sub">{it.sub}</div>}
        </div>
      ))}
    </div>
  );
}
