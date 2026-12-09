import React, { useMemo } from 'react';
import { useStore } from '../lib/store.jsx';
import { metrics, overall } from '../lib/calc.js';
import { buildStats } from '../lib/stats.js';
import { Badge, Button, Card, Empty, Icon, Ring, Stat } from '../components/ui.jsx';
import { BarChart } from '../components/charts.jsx';
import { ProjectAvatar, ProjectProgress, StatusBadge, DeadlineBadge } from '../components/shared.jsx';
import {
  clock, compactMoney, fmtDate, fmtDateLong, fmtTime, fmtWeekday, hueOf, longDur, money, num, pct, relDays, sec, TOMAN, fmtDayMonth,
} from '../lib/format.js';
import { daysBetween, toJ } from '../lib/jalali.js';

export default function OverviewPage({ go, openImport }) {
  const { state } = useStore();
  const { projects, invoices, settings } = state;
  const o = useMemo(() => overall(projects, invoices), [projects, invoices]);
  const st = useMemo(() => buildStats(projects, '30'), [projects]);
  const rows = useMemo(() => projects.map((p) => ({ p, m: metrics(p) })), [projects]);
  const last14 = st.daily.slice(-14).map((d) => ({
    label: num(toJ(d.date).jd),
    fullLabel: `${fmtWeekday(d.date)} ${fmtDateLong(d.date)}`,
    value: d.sec,
    tip: `${sec(d.sec)} ثانیه · ${money(d.cost)} ${TOMAN} · ${num(d.files)} فایل`,
  }));

  const now = new Date();
  const goal = settings.dailyGoalSec || 0;
  const todaySec = st.today.sec;

  if (!projects.length) {
    return (
      <div className="page">
        <PageHead title="نمای کلی" sub={`${fmtWeekday(now)} ${fmtDateLong(now)}`} />
        <Card className="hero-empty">
          <Empty icon="film" title="هنوز پروژه‌ای ندارید" hint="فایل RAR یا ZIP پروژه را اضافه کنید تا ویدیوها، مدت‌زمان‌ها و مبلغ‌ها خودکار محاسبه شوند.">
            <Button variant="primary" icon="plus" onClick={openImport}>
              افزودن اولین پروژه
            </Button>
          </Empty>
        </Card>
      </div>
    );
  }

  const deadlines = rows
    .filter(({ p, m }) => p.deadline && !m.isDone)
    .map((x) => ({ ...x, d: daysBetween(now, new Date(x.p.deadline)) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, 5);

  return (
    <div className="page">
      <PageHead
        title="نمای کلی"
        sub={`${fmtWeekday(now)} ${fmtDateLong(now)}`}
        actions={
          <Button variant="primary" icon="plus" onClick={openImport}>
            پروژه جدید
          </Button>
        }
      />

      <div className="grid-stats">
        <Stat icon="coin" tone="green" label="درآمد کسب‌شده" value={money(o.earned)} unit={TOMAN} sub={`از مجموع ${money(o.totalCost)} ${TOMAN}`} />
        <Stat icon="hourglass" tone="amber" label="درآمد باقی‌مانده" value={money(o.remainCost)} unit={TOMAN} sub={`${num(o.remainFiles)} فایل در انتظار انجام`} />
        <Stat icon="check" tone="cyan" label="ثانیه انجام‌شده" value={sec(o.doneSec)} unit="ثانیه" sub={<><bdi dir="ltr">{clock(o.doneSec)}</bdi> · {num(o.doneFiles)} فایل{o.totalFrames > 0 ? ` · ${num(o.doneFrames)} فریم` : ''}</>} />
        <Stat icon="clock" tone="violet" label="ثانیه باقی‌مانده" value={sec(o.remainSec)} unit="ثانیه" sub={<><bdi dir="ltr">{clock(o.remainSec)}</bdi> · از {sec(o.totalSec)} ثانیه{o.totalFrames > 0 ? ` · ${num(o.remainFrames)} فریم مانده` : ''}</>} />
        <Stat
          icon="wallet"
          tone="pink"
          label={o.outstanding >= 0 ? 'طلب پرداخت‌نشده' : 'پیش‌دریافت'}
          value={money(Math.abs(o.outstanding))}
          unit={TOMAN}
          sub={`دریافت‌شده: ${money(o.received)} ${TOMAN}`}
        />
        <Stat icon="layers" tone="blue" label="پروژه‌ها" value={num(o.projects)} unit="پروژه" sub={`${num(o.activeProjects)} فعال · ${num(o.doneProjects)} تمام‌شده`} />
      </div>

      <div className="grid-2">
        <Card title="پیشرفت کلی" icon="target">
          <div className="overall">
            <Ring value={o.progress} size={150} thickness={14} hue={262}>
              <b className="ring-big">{num(o.progress * 100, 1)}٪</b>
              <small>انجام‌شده</small>
            </Ring>
            <div className="overall-lines">
              <Line label="مجموع زمان همه پروژه‌ها" value={`${sec(o.totalSec)} ثانیه`} sub={longDur(o.totalSec)} />
              <Line label="انجام‌شده" value={`${sec(o.doneSec)} ثانیه`} sub={longDur(o.doneSec)} tone="cyan" />
              <Line label="باقی‌مانده" value={`${sec(o.remainSec)} ثانیه`} sub={longDur(o.remainSec)} tone="violet" />
              <Line label="میانگین ثبت‌شده در ۳۰ روز اخیر" value={`${sec(st.kpi.avgPerDay)} ثانیه/روز`} sub={st.forecast.days != null ? `پیش‌بینی اتمام همه: ${fmtDateLong(st.forecast.date)} (${relDays(st.forecast.days)})` : 'برای پیش‌بینی، چند فایل را انجام‌شده علامت بزنید'} />
            </div>
            <div className="overall-chart">
              <div className="mini-title">ثانیه‌های انجام‌شده، ۱۴ روز اخیر</div>
              <BarChart data={last14} height={170} hue={190} fmt={(v) => num(v)} tipFmt={(v) => sec(v)} unitLabel="ثانیه" />
            </div>
          </div>
        </Card>

        <Card title="امروز" icon="flame">
          <div className="today">
            {goal > 0 ? (
              <Ring value={todaySec / goal} size={128} thickness={12} hue={152} id="today">
                <b className="ring-big">{num(Math.min(100, (todaySec / goal) * 100))}٪</b>
                <small>هدف روزانه</small>
              </Ring>
            ) : (
              <Ring value={0} size={128} thickness={12} hue={152} id="today">
                <b className="ring-big">{sec(todaySec)}</b>
                <small>ثانیه</small>
              </Ring>
            )}
            <div className="today-lines">
              <div>
                <span>انجام‌شده امروز</span>
                <b>{sec(todaySec)} ثانیه</b>
              </div>
              <div>
                <span>درآمد امروز</span>
                <b className="money-text">
                  {money(st.today.cost)} {TOMAN}
                </b>
              </div>
              <div>
                <span>فایل‌های امروز</span>
                <b>{num(st.today.files)}</b>
              </div>
              {st.today.frames > 0 && (
                <div>
                  <span>فریم‌های امروز</span>
                  <b>{num(st.today.frames)}</b>
                </div>
              )}
              {goal > 0 && (
                <div>
                  <span>هدف</span>
                  <b>{num(goal)} ثانیه</b>
                </div>
              )}
              <div>
                <span>روزهای متوالی</span>
                <b>
                  <Icon name="flame" size={14} /> {num(st.allTime.streak.current)} روز
                </b>
              </div>
            </div>
          </div>
        </Card>
      </div>

      <Card title="همه پروژه‌ها" icon="layers" pad={false} actions={<Button icon="chevL" onClick={() => go('projects')}>مشاهده کارت‌ها</Button>}>
        <div className="table-scroll">
          <table className="table compact">
            <thead>
              <tr>
                <th>پروژه</th>
                <th>نرخ/دقیقه</th>
                <th>فایل‌ها</th>
                <th style={{ minWidth: 112 }}>پیشرفت</th>
                <th>انجام / مانده (ث)</th>
                <th>درآمد کسب‌شده</th>
                <th>درآمد مانده</th>
                <th>شروع / پایان</th>
                <th>وضعیت</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ p, m }) => (
                <tr key={p.id} className="clickable" onClick={() => go('project', p.id)}>
                  <td>
                    <div className="cell-name">
                      <ProjectAvatar name={p.name} size={34} />
                      <div>
                        <b className="ellipsis" dir="auto" title={p.name}>{p.name}</b>
                        {p.client && <small className="muted">{p.client}</small>}
                      </div>
                    </div>
                  </td>
                  <td>{money(p.rate)}</td>
                  <td>
                    <div className="stack-cell">
                      <span>{num(m.doneFiles)} / {num(m.nFiles)}</span>
                      {m.totalFrames > 0 && <small className="muted">{num(m.doneFrames)} / {num(m.totalFrames)} فریم</small>}
                    </div>
                  </td>
                  <td>
                    <ProjectProgress p={p} m={m} />
                  </td>
                  <td>
                    <div className="stack-cell">
                      <span className="cyan-text">{sec(m.doneSec)}</span>
                      <small className="muted">مانده: {sec(m.remainSec)}</small>
                    </div>
                  </td>
                  <td className="money-text">{money(m.earned)}</td>
                  <td className="amber-text">{money(m.remainCost)}</td>
                  <td>
                    <div className="stack-cell">
                      <span>{fmtDate(p.createdAt)}</span>
                      <small className="muted">{p.finishedAt ? `پایان: ${fmtDate(p.finishedAt)}` : 'در جریان'}</small>
                    </div>
                  </td>
                  <td>
                    <StatusBadge m={m} />
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td>جمع کل</td>
                <td />
                <td>
                  <div className="stack-cell">
                    <span>{num(o.doneFiles)} / {num(o.nFiles)}</span>
                    {o.totalFrames > 0 && <small className="muted">{num(o.doneFrames)} / {num(o.totalFrames)} فریم</small>}
                  </div>
                </td>
                <td>
                  <div className="pp">
                    <span className="pp-num" style={{ width: 'auto' }}>{num(o.progress * 100, 1)}٪</span>
                  </div>
                </td>
                <td>
                  <div className="stack-cell">
                    <span className="cyan-text">{sec(o.doneSec)}</span>
                    <small className="muted">مانده: {sec(o.remainSec)}</small>
                  </div>
                </td>
                <td className="money-text">{money(o.earned)}</td>
                <td className="amber-text">{money(o.remainCost)}</td>
                <td />
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      </Card>

      <div className="grid-2 eq">
        <Card title="آخرین فایل‌های انجام‌شده" icon="checkAll">
          {st.recent.length === 0 ? (
            <p className="muted">هنوز فایلی انجام‌شده علامت نخورده است.</p>
          ) : (
            <ul className="activity">
              {st.recent.slice(0, 8).map((e) => (
                <li key={e.fileId + e.t.getTime()}>
                  <span className="dot" style={{ background: `hsl(${hueOf(e.projectName)} 85% 62%)` }} />
                  <div className="act-main">
                    <b className="bidi-file"><bdi dir="ltr">{e.fileName}</bdi></b>
                    <small className="muted ellipsis" dir="auto">{e.projectName}</small>
                  </div>
                  <div className="act-side">
                    <span className="money-text">{money(e.cost)}</span>
                    <small className="muted">
                      {fmtDate(e.t)} · {fmtTime(e.t)}
                    </small>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="مهلت‌ها و پیش‌بینی" icon="calendar">
          {deadlines.length === 0 && st.rows.filter((r) => r.etaDays != null).length === 0 ? (
            <p className="muted">مهلت تحویلی ثبت نشده است. در صفحه هر پروژه می‌توانید مهلت تعیین کنید.</p>
          ) : (
            <ul className="activity">
              {deadlines.map(({ p, m, d }) => (
                <li key={p.id} className="clickable" onClick={() => go('project', p.id)}>
                  <ProjectAvatar name={p.name} size={30} />
                  <div className="act-main">
                    <b className="ellipsis">{p.name}</b>
                    <small className="muted">
                      {fmtDate(p.deadline)} · {sec(m.remainSec)} ثانیه مانده
                    </small>
                  </div>
                  <Badge tone={d < 0 ? 'red' : d <= 2 ? 'amber' : 'neutral'}>{relDays(d)}</Badge>
                </li>
              ))}
              {st.rows
                .filter((r) => r.etaDays != null && !deadlines.find((x) => x.p.id === r.p.id))
                .slice(0, 5 - deadlines.length)
                .map((r) => (
                  <li key={`eta${r.p.id}`} className="clickable" onClick={() => go('project', r.p.id)}>
                    <ProjectAvatar name={r.p.name} size={30} />
                    <div className="act-main">
                      <b className="ellipsis">{r.p.name}</b>
                      <small className="muted">پیش‌بینی پایان با سرعت فعلی</small>
                    </div>
                    <Badge tone="violet">{fmtDate(r.etaDate)}</Badge>
                  </li>
                ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

function Line({ label, value, sub, tone }) {
  return (
    <div className={`oline ${tone || ''}`}>
      <span>{label}</span>
      <b>{value}</b>
      {sub && <small className="muted">{sub}</small>}
    </div>
  );
}

export function PageHead({ title, sub, actions }) {
  return (
    <div className="page-head">
      <div>
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      <div className="page-actions">{actions}</div>
    </div>
  );
}
