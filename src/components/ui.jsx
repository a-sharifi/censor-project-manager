import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MONTHS, WEEKDAYS_SHORT, fromJ, monthLength, toJ, weekdayIndex, startOfDay, dayKey } from '../lib/jalali.js';
import { fmtDate, num, raw, toEn, getDigits } from '../lib/format.js';

/* ------------------------------------------------------------------ Icons */
const P = {
  dashboard: (<><rect x="3" y="3" width="7" height="9" rx="2" /><rect x="14" y="3" width="7" height="5" rx="2" /><rect x="14" y="12" width="7" height="9" rx="2" /><rect x="3" y="16" width="7" height="5" rx="2" /></>),
  folder: (<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />),
  chart: (<><path d="M4 20V10" /><path d="M10 20V4" /><path d="M16 20v-7" /><path d="M22 20H2" /></>),
  settings: (<><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></>),
  plus: (<><path d="M12 5v14" /><path d="M5 12h14" /></>),
  check: (<path d="M20 6 9 17l-5-5" />),
  x: (<><path d="M18 6 6 18" /><path d="m6 6 12 12" /></>),
  trash: (<><path d="M3 6h18" /><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" /><path d="M10 11v6" /><path d="M14 11v6" /></>),
  edit: (<><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" /></>),
  calendar: (<><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4" /><path d="M8 2v4" /><path d="M3 10h18" /></>),
  clock: (<><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>),
  coin: (<><circle cx="12" cy="12" r="9" /><path d="M14.8 9a2.8 2.8 0 0 0-2.8-1.5c-1.7 0-3 .9-3 2.2 0 3 6 1.6 6 4.6 0 1.3-1.4 2.2-3 2.2A3 3 0 0 1 9 14.8" /><path d="M12 6v1.5" /><path d="M12 16.5V18" /></>),
  wallet: (<><path d="M20 12V8a2 2 0 0 0-2-2H5a2 2 0 0 1 0-4h13" /><path d="M3 5v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4" /><path d="M18 12a2 2 0 0 0 0 4h4v-4z" /></>),
  upload: (<><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="m17 8-5-5-5 5" /><path d="M12 3v12" /></>),
  download: (<><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="m7 10 5 5 5-5" /><path d="M12 15V3" /></>),
  search: (<><circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3" /></>),
  chevR: (<path d="m9 18 6-6-6-6" />),
  chevL: (<path d="m15 18-6-6 6-6" />),
  chevD: (<path d="m6 9 6 6 6-6" />),
  film: (<><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M7 3v18" /><path d="M17 3v18" /><path d="M3 12h18" /><path d="M3 7.5h4" /><path d="M3 16.5h4" /><path d="M17 7.5h4" /><path d="M17 16.5h4" /></>),
  flame: (<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.4-.5-2-1-3-1.1-2.1-.2-4 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.2.4-2.4 1-3 0 1.4.9 2.5 2.5 2.5z" />),
  trophy: (<><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" /><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" /><path d="M4 22h16" /><path d="M10 14.7V17c0 .6-.5 1-1.2 1.2C7.8 18.5 7 20 7 22" /><path d="M14 14.7V17c0 .6.5 1 1.2 1.2 1 .3 1.8 1.8 1.8 3.8" /><path d="M18 2H6v7a6 6 0 0 0 12 0z" /></>),
  trend: (<><path d="m22 7-8.5 8.5-5-5L2 17" /><path d="M16 7h6v6" /></>),
  trendDown: (<><path d="m22 17-8.5-8.5-5 5L2 7" /><path d="M16 17h6v-6" /></>),
  sun: (<><circle cx="12" cy="12" r="4" /><path d="M12 2v2" /><path d="M12 20v2" /><path d="m4.9 4.9 1.4 1.4" /><path d="m17.7 17.7 1.4 1.4" /><path d="M2 12h2" /><path d="M20 12h2" /><path d="m6.3 17.7-1.4 1.4" /><path d="m19.1 4.9-1.4 1.4" /></>),
  moon: (<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9z" />),
  undo: (<><path d="M3 7v6h6" /><path d="M21 17a9 9 0 0 0-15-6.7L3 13" /></>),
  target: (<><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1" /></>),
  info: (<><circle cx="12" cy="12" r="9" /><path d="M12 16v-4" /><path d="M12 8h.01" /></>),
  alert: (<><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" /><path d="M12 9v4" /><path d="M12 17h.01" /></>),
  layers: (<><path d="m12 2 10 5-10 5L2 7z" /><path d="m2 17 10 5 10-5" /><path d="m2 12 10 5 10-5" /></>),
  file: (<><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6" /></>),
  list: (<><path d="M8 6h13" /><path d="M8 12h13" /><path d="M8 18h13" /><path d="M3 6h.01" /><path d="M3 12h.01" /><path d="M3 18h.01" /></>),
  grid: (<><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /></>),
  sparkle: (<><path d="m12 3 1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z" /><path d="M19 3v4" /><path d="M21 5h-4" /></>),
  database: (<><ellipse cx="12" cy="5" rx="9" ry="3" /><path d="M3 5v14a9 3 0 0 0 18 0V5" /><path d="M3 12a9 3 0 0 0 18 0" /></>),
  user: (<><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>),
  more: (<><circle cx="12" cy="12" r="1" /><circle cx="12" cy="5" r="1" /><circle cx="12" cy="19" r="1" /></>),
  filePlus: (<><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6" /><path d="M12 18v-6" /><path d="M9 15h6" /></>),
  checkAll: (<><path d="M18 6 7 17l-5-5" /><path d="m22 10-7.5 7.5L13 16" /></>),
  hourglass: (<><path d="M5 22h14" /><path d="M5 2h14" /><path d="M17 22v-4.2a2 2 0 0 0-.6-1.4L12 12l-4.4 4.4a2 2 0 0 0-.6 1.4V22" /><path d="M7 2v4.2a2 2 0 0 0 .6 1.4L12 12l4.4-4.4a2 2 0 0 0 .6-1.4V2" /></>),
  receipt: (<><path d="M4 2v20l3-2 2.5 2L12 20l2.5 2L17 20l3 2V2l-3 2-2.5-2L12 4 9.5 2 7 4z" /><path d="M8 9h8" /><path d="M8 13h8" /><path d="M8 17h5" /></>),
  card: (<><rect x="2" y="5" width="20" height="14" rx="2.5" /><path d="M2 10h20" /><path d="M6 15h4" /></>),
  play: (<polygon points="6 3 20 12 6 21 6 3" />),
  pause: (<><rect x="6" y="4" width="4" height="16" rx="1" /><rect x="14" y="4" width="4" height="16" rx="1" /></>),
  stop: (<rect x="5" y="5" width="14" height="14" rx="2" />),
};

export function Icon({ name, size = 18, className = '', stroke = 1.9 }) {
  return (
    <svg
      className={`icon ${className}`}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {P[name]}
    </svg>
  );
}

/* ------------------------------------------------------------------ Basics */
export function Button({ variant = 'ghost', icon, children, className = '', ...rest }) {
  return (
    <button className={`btn btn-${variant} ${className}`} {...rest}>
      {icon && <Icon name={icon} size={17} />}
      {children}
    </button>
  );
}

export function IconButton({ icon, title, danger, className = '', ...rest }) {
  return (
    <button className={`icon-btn ${danger ? 'danger' : ''} ${className}`} title={title} aria-label={title} {...rest}>
      <Icon name={icon} size={17} />
    </button>
  );
}

export function Badge({ tone = 'neutral', children, icon }) {
  return (
    <span className={`badge badge-${tone}`}>
      {icon && <Icon name={icon} size={13} />}
      {children}
    </span>
  );
}

export function Segmented({ value, onChange, options }) {
  return (
    <div className="segmented">
      {options.map((o) => (
        <button key={o.value} className={value === o.value ? 'on' : ''} onClick={() => onChange(o.value)}>
          {o.icon && <Icon name={o.icon} size={15} />}
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Empty({ icon = 'folder', title, hint, children }) {
  return (
    <div className="empty">
      <div className="empty-ico">
        <Icon name={icon} size={30} />
      </div>
      <h3>{title}</h3>
      {hint && <p>{hint}</p>}
      {children}
    </div>
  );
}

export function Progress({ value, hue = 262, height = 8, className = '' }) {
  const v = Math.max(0, Math.min(1, value || 0));
  return (
    <div className={`progress ${className}`} style={{ height }}>
      <div
        className="progress-fill"
        style={{ width: `${v * 100}%`, '--h': hue, minWidth: v > 0 ? height : 0 }}
      />
    </div>
  );
}

export function Ring({ value, size = 120, thickness = 11, hue = 262, children, id }) {
  const v = Math.max(0, Math.min(1, value || 0));
  const r = (size - thickness) / 2;
  const c = 2 * Math.PI * r;
  const gid = `ring-${id || hue}-${size}`;
  return (
    <div className="ring" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={`hsl(${hue} 90% 66%)`} />
            <stop offset="100%" stopColor={`hsl(${(hue + 50) % 360} 90% 60%)`} />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} className="ring-track" strokeWidth={thickness} fill="none" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={`url(#${gid})`}
          strokeWidth={thickness}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - v)}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          className="ring-arc"
        />
      </svg>
      <div className="ring-center">{children}</div>
    </div>
  );
}

export function Stat({ icon, label, value, unit, sub, tone = 'violet', trend }) {
  return (
    <div className={`stat tone-${tone}`}>
      <div className="stat-top">
        <span className="stat-ico">
          <Icon name={icon} size={18} />
        </span>
        <span className="stat-label">{label}</span>
        {trend != null && Number.isFinite(trend) && (
          <span className={`trend ${trend >= 0 ? 'up' : 'down'}`}>
            <Icon name={trend >= 0 ? 'trend' : 'trendDown'} size={13} />
            {num(Math.abs(trend) * 100)}٪
          </span>
        )}
      </div>
      <div className="stat-value">
        <span className="num">{value}</span>
        {unit && <span className="unit">{unit}</span>}
      </div>
      {sub && <div className="stat-sub">{sub}</div>}
    </div>
  );
}

export function Card({ title, icon, actions, children, className = '', pad = true }) {
  return (
    <section className={`card ${className}`}>
      {(title || actions) && (
        <header className="card-head">
          <h3>
            {icon && <Icon name={icon} size={17} />}
            {title}
          </h3>
          <div className="card-actions">{actions}</div>
        </header>
      )}
      <div className={pad ? 'card-body' : ''}>{children}</div>
    </section>
  );
}

/* ------------------------------------------------------------------ Modal */
export function Modal({ open, onClose, title, children, footer, width = 560, icon }) {
  useEffect(() => {
    if (!open) return undefined;
    const h = (e) => e.key === 'Escape' && onClose?.();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className="modal" style={{ width: `min(${width}px, calc(100vw - 48px))` }} role="dialog" aria-modal="true">
        <header className="modal-head">
          <h2>
            {icon && <Icon name={icon} size={20} />}
            {title}
          </h2>
          <IconButton icon="x" title="بستن" onClick={onClose} />
        </header>
        <div className="modal-body">{children}</div>
        {footer && <footer className="modal-foot">{footer}</footer>}
      </div>
    </div>,
    document.body,
  );
}

export function Confirm({ open, title, message, confirmLabel = 'تأیید', danger, onConfirm, onClose }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      icon={danger ? 'alert' : 'info'}
      width={460}
      footer={
        <>
          <Button onClick={onClose}>انصراف</Button>
          <Button
            variant={danger ? 'danger' : 'primary'}
            onClick={() => {
              onConfirm();
              onClose();
            }}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <p className="muted" style={{ lineHeight: 2 }}>{message}</p>
    </Modal>
  );
}

/* ------------------------------------------------------------------ Fields */
export function Field({ label, hint, children, className = '' }) {
  return (
    <label className={`field ${className}`}>
      {label && <span className="field-label">{label}</span>}
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}

/** Numeric input. Accepts Persian digits, shows thousand separators. */
export function NumberField({ value, onChange, decimals = 0, placeholder, suffix, autoFocus, min = 0 }) {
  const fmt = (v) => (v === '' || v == null ? '' : num(v, decimals));
  const [text, setText] = useState(fmt(value));
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setText(fmt(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, decimals, getDigits()]);
  return (
    <div className="input-wrap">
      <input
        className="input num-input"
        inputMode="decimal"
        autoFocus={autoFocus}
        placeholder={placeholder}
        value={text}
        onFocus={() => {
          focused.current = true;
        }}
        onBlur={() => {
          focused.current = false;
          setText(fmt(value));
        }}
        onChange={(e) => {
          let t = toEn(e.target.value).replace(/[^\d.]/g, '');
          if (decimals === 0) t = t.replace(/\./g, '');
          const parts = t.split('.');
          if (parts.length > 2) t = `${parts[0]}.${parts.slice(1).join('')}`;
          if (t === '') {
            setText('');
            onChange('');
            return;
          }
          const n = Math.max(min, Number(t));
          const [ip, fp] = t.split('.');
          const shown = num(Number(ip), 0) + (fp !== undefined ? (getDigits() === 'fa' ? '٫' : '.') + raw(fp) : '');
          setText(shown);
          onChange(n);
        }}
      />
      {suffix && <span className="input-suffix">{suffix}</span>}
    </div>
  );
}

/* ------------------------------------------------------------------ Jalali date picker */
export function DateField({ value, onChange, allowClear = false, placeholder = 'انتخاب تاریخ', keepTime = true, min }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ top: 0, left: 0 });
  const ref = useRef(null);
  const btn = useRef(null);
  const popRef = useRef(null);
  const d = value ? new Date(value) : null;
  const base = d || new Date();
  const [view, setView] = useState(() => toJ(base));

  useEffect(() => {
    if (!open) return undefined;
    setView(toJ(value ? new Date(value) : new Date()));
    const onDown = (e) => {
      if (ref.current?.contains(e.target) || popRef.current?.contains(e.target)) return;
      setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };
    const onScroll = () => setOpen(false);
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', onScroll);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('resize', onScroll);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const pick = (jy, jm, jd) => {
    const h = keepTime && d ? d.getHours() : 12;
    const m = keepTime && d ? d.getMinutes() : 0;
    onChange(fromJ(jy, jm, jd, h, m).toISOString());
    setOpen(false);
  };

  const first = weekdayIndex(fromJ(view.jy, view.jm, 1));
  const len = monthLength(view.jy, view.jm);
  const todayJ = toJ(new Date());
  const sel = d ? toJ(d) : null;
  const years = useMemo(() => {
    const y = toJ(new Date()).jy;
    return Array.from({ length: 16 }, (_, i) => y - 10 + i);
  }, []);
  const shift = (n) => {
    let m = view.jm + n;
    let y = view.jy;
    if (m > 12) {
      m = 1;
      y += 1;
    }
    if (m < 1) {
      m = 12;
      y -= 1;
    }
    setView({ ...view, jy: y, jm: m });
  };

  return (
    <div className="datefield" ref={ref}>
      <button
        type="button"
        ref={btn}
        className="input date-btn"
        onClick={() => {
          const r = btn.current.getBoundingClientRect();
          const H = 376;
          const W = 304;
          const spaceBelow = window.innerHeight - r.bottom - 12;
          const top = spaceBelow >= H ? r.bottom + 6 : Math.max(12, Math.min(r.top - H - 6, window.innerHeight - H - 12));
          const left = Math.min(Math.max(12, r.right - W), window.innerWidth - W - 12);
          setPos({ top, left });
          setOpen((o) => !o);
        }}
      >
        <Icon name="calendar" size={16} />
        <span className={d ? '' : 'placeholder'}>{d ? fmtDate(d) : placeholder}</span>
      </button>
      {open &&
        createPortal(
          <div ref={popRef} className="popover cal" style={{ top: pos.top, left: pos.left }}>
            <div className="cal-head">
              <IconButton icon="chevR" title="ماه قبل" onClick={() => shift(-1)} />
              <div className="cal-sel">
                <select value={view.jm} onChange={(e) => setView({ ...view, jm: Number(e.target.value) })}>
                  {MONTHS.map((m, i) => (
                    <option key={m} value={i + 1}>
                      {m}
                    </option>
                  ))}
                </select>
                <select value={view.jy} onChange={(e) => setView({ ...view, jy: Number(e.target.value) })}>
                  {(years.includes(view.jy) ? years : [...years, view.jy].sort()).map((y) => (
                    <option key={y} value={y}>
                      {raw(y)}
                    </option>
                  ))}
                </select>
              </div>
              <IconButton icon="chevL" title="ماه بعد" onClick={() => shift(1)} />
            </div>
            <div className="cal-grid">
              {WEEKDAYS_SHORT.map((w, i) => (
                <span key={i} className="cal-wd">
                  {w}
                </span>
              ))}
              {Array.from({ length: first }).map((_, i) => (
                <span key={`e${i}`} />
              ))}
              {Array.from({ length: len }, (_, i) => i + 1).map((day) => {
                const isSel = sel && sel.jy === view.jy && sel.jm === view.jm && sel.jd === day;
                const isToday = todayJ.jy === view.jy && todayJ.jm === view.jm && todayJ.jd === day;
                const disabled = min && fromJ(view.jy, view.jm, day, 23, 59) < startOfDay(new Date(min));
                return (
                  <button
                    type="button"
                    key={day}
                    disabled={disabled}
                    className={`cal-day ${isSel ? 'sel' : ''} ${isToday ? 'today' : ''}`}
                    onClick={() => pick(view.jy, view.jm, day)}
                  >
                    {num(day)}
                  </button>
                );
              })}
            </div>
            <div className="cal-foot">
              <button type="button" className="link" onClick={() => pick(todayJ.jy, todayJ.jm, todayJ.jd)}>
                امروز
              </button>
              {allowClear && (
                <button
                  type="button"
                  className="link danger"
                  onClick={() => {
                    onChange(null);
                    setOpen(false);
                  }}
                >
                  پاک کردن
                </button>
              )}
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}

/* ------------------------------------------------------------------ Toasts */
export function Toasts({ toasts }) {
  return (
    <div className="toasts">
      {toasts.map((t) => (
        <div key={t.id} className={`toast toast-${t.kind}`}>
          <Icon name={t.kind === 'err' ? 'alert' : 'check'} size={17} />
          <span>{t.msg}</span>
          {t.action && (
            <button className="link" onClick={t.action.run}>
              {t.action.label}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

export { dayKey };
