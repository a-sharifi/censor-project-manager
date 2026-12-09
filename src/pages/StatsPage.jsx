import React, { useMemo, useState } from 'react';
import { useStore } from '../lib/store.jsx';
import { buildStats, RANGES } from '../lib/stats.js';
import { metrics } from '../lib/calc.js';
import { Badge, Card, Empty, Icon, Progress, Segmented, Stat } from '../components/ui.jsx';
import { AreaChart, BarChart, Donut, HBars, Heatmap, PALETTE, compactAxis } from '../components/charts.jsx';
import { ProjectAvatar } from '../components/shared.jsx';
import { PageHead } from './OverviewPage.jsx';
import {
  clock, fmtDateLong, fmtDayMonth, fmtMonthIdx, fmtWeekday, hueOf, longDur, money, num, relDays, sec, TOMAN, compactMoney,
} from '../lib/format.js';
import { WEEKDAYS, WEEKDAYS_SHORT } from '../lib/jalali.js';

const trendOf = (cur, prev) => (prev == null ? null : prev === 0 ? (cur > 0 ? 1 : null) : (cur - prev) / prev);

function moneyAxis(maxVal) {
  if (maxVal >= 1e6) return { fmt: (v) => num(v / 1e6, v / 1e6 < 10 ? 1 : 0), unit: 'میلیون تومان', div: 1e6 };
  return { fmt: (v) => num(v / 1e3, 0), unit: 'هزار تومان', div: 1e3 };
}

const MONTHS_SHORT = ['فرو', 'ارد', 'خرد', 'تیر', 'مرد', 'شهر', 'مهر', 'آبا', 'آذر', 'دی', 'بهم', 'اسف'];
const shortMonthIdx = (idx) => MONTHS_SHORT[idx % 12];

export default function StatsPage({ go }) {
  const { state } = useStore();
  const [range, setRange] = useState('30');
  const [metric, setMetric] = useState('sec');
  const [monthMetric, setMonthMetric] = useState('cost');
  const projects = state.projects;
  const s = useMemo(() => buildStats(projects, range, new Date(), state.workSessions), [projects, range, state.workSessions]);

  if (!projects.length) {
    return (
      <div className="page">
        <PageHead title="آمار و تحلیل" sub="گزارش کامل عملکرد، درآمد و پیشرفت" />
        <Card>
          <Empty icon="chart" title="هنوز داده‌ای برای نمایش نیست" hint="با افزودن پروژه و علامت‌زدن فایل‌های انجام‌شده، آمار اینجا ساخته می‌شود." />
        </Card>
      </div>
    );
  }

  const k = s.kpi;
  const activeRows = s.rows.filter((r) => !r.m.isDone);
  const doneRows = s.rows.filter((r) => r.m.isDone);

  /* ---- daily chart ---- */
  const dailyData = s.daily.map((d) => ({
    label: fmtDayMonth(d.date),
    fullLabel: `${fmtWeekday(d.date)} ${fmtDateLong(d.date)}`,
    value: metric === 'sec' ? d.sec : metric === 'cost' ? d.cost : metric === 'frames' ? d.frames : d.files,
    tip:
      metric === 'sec'
        ? `${sec(d.sec)} ثانیه · ${num(d.files)} فایل`
        : metric === 'cost'
          ? `${money(d.cost)} ${TOMAN}`
          : metric === 'frames'
            ? `${num(d.frames)} فریم · ${sec(d.sec)} ثانیه`
            : `${num(d.files)} فایل · ${sec(d.sec)} ثانیه`,
  }));
  const dailyMax = Math.max(0, ...dailyData.map((d) => d.value));
  const dAxis = metric === 'cost' ? moneyAxis(dailyMax) : { fmt: compactAxis, unit: metric === 'sec' ? 'ثانیه' : metric === 'frames' ? 'فریم' : 'فایل' };

  /* ---- monthly ---- */
  const monthVals = s.monthly.map((m) => (monthMetric === 'cost' ? m.cost : monthMetric === 'sec' ? m.sec : monthMetric === 'frames' ? m.frames : m.files));
  const mAxis = monthMetric === 'cost' ? moneyAxis(Math.max(0, ...monthVals)) : { fmt: compactAxis, unit: monthMetric === 'sec' ? 'ثانیه' : monthMetric === 'frames' ? 'فریم' : 'فایل' };
  const monthData = s.monthly.map((m, i) => ({
    label: shortMonthIdx(m.idx),
    fullLabel: fmtMonthIdx(m.idx, true),
    value: monthVals[i],
    tip: `${money(m.cost)} ${TOMAN} · ${sec(m.sec)} ثانیه${m.frames ? ` · ${num(m.frames)} فریم` : ''} · ${num(m.files)} فایل`,
  }));

  /* ---- cumulative ---- */
  const cumMax = s.cumulative.length ? s.cumulative[s.cumulative.length - 1].cost : 0;
  const cAxis = moneyAxis(cumMax);
  const cumData = s.cumulative.map((d) => ({
    label: fmtDayMonth(d.date),
    fullLabel: fmtDateLong(d.date),
    value: d.cost,
    tip: `${money(d.cost)} ${TOMAN}`,
  }));

  /* ---- weekday / hour / clip histogram ---- */
  const wdMetric = (w) => w.sec;
  const weekdayData = s.weekday.map((w, i) => ({
    label: WEEKDAYS_SHORT[i],
    fullLabel: WEEKDAYS[i],
    value: wdMetric(w),
    tip: `${sec(w.sec)} ثانیه · ${money(w.cost)} ${TOMAN} · ${num(w.files)} فایل`,
  }));
  const hourData = s.hour.map((h, i) => ({
    label: num(i),
    fullLabel: `ساعت ${num(i)} تا ${num(i + 1)}`,
    value: h.sec,
    tip: `${sec(h.sec)} ثانیه · ${num(h.files)} فایل`,
  }));
  const bestWd = s.weekday.reduce((b, w, i) => (w.sec > (b?.v || 0) ? { v: w.sec, i } : b), null);
  const bestHour = s.hour.reduce((b, h, i) => (h.sec > (b?.v || 0) ? { v: h.sec, i } : b), null);
  const clipData = s.clips.buckets.map((b) => ({
    label: b.label.replace('بیش از ', '>').replace('زیر ', '<'),
    fullLabel: b.label,
    value: b.count,
    tip: `${num(b.count)} فایل · ${sec(b.sec)} ثانیه · ${num(b.doneCount)} انجام‌شده`,
  }));

  /* ---- projects ---- */
  const byValue = [...s.rows].sort((a, b) => b.m.totalCost - a.m.totalCost);
  const valueSegs = byValue.slice(0, 8).map((r, i) => ({ label: r.p.name, value: r.m.totalCost, color: PALETTE[i % PALETTE.length], display: money(r.m.totalCost) }));
  const restVal = byValue.slice(8).reduce((t, r) => t + r.m.totalCost, 0);
  if (restVal > 0) valueSegs.push({ label: 'سایر', value: restVal, color: 'hsl(240 10% 50%)', display: money(restVal) });
  const f = s.finance;
  const paySegs = [
    { label: 'دریافت‌شده', value: Math.min(f.received, f.earned || f.received), color: 'hsl(152 70% 52%)', display: money(f.received) },
    { label: 'طلب پرداخت‌نشده', value: Math.max(0, f.outstanding), color: 'hsl(36 95% 60%)', display: money(Math.max(0, f.outstanding)) },
    { label: 'کار باقی‌مانده', value: f.remainCost, color: 'hsl(262 90% 68%)', display: money(f.remainCost) },
  ];

  const intakeVals = s.monthly.map((m) => m.addedSec);
  const intakeData = s.monthly.map((m) => ({
    label: shortMonthIdx(m.idx),
    fullLabel: fmtMonthIdx(m.idx, true),
    value: m.addedSec,
    tip: `${num(m.addedProjects)} پروژه · ${sec(m.addedSec)} ثانیه · ${money(m.addedValue)} ${TOMAN}`,
  }));

  const t = s.allTime;

  return (
    <div className="page stats">
      <PageHead
        title="آمار و تحلیل"
        sub="گزارش کامل عملکرد، درآمد و پیشرفت"
        actions={<Segmented value={range} onChange={setRange} options={RANGES.map((r) => ({ value: r.key, label: r.label }))} />}
      />

      {/* KPIs for the selected period */}
      <div className="grid-stats">
        <Stat icon="coin" tone="green" label={`درآمد (${s.range.label})`} value={money(k.earned)} unit={TOMAN} trend={trendOf(k.earned, s.prev?.earned)} sub={s.prev ? `دوره قبل: ${money(s.prev.earned)}` : `میانگین هر روز فعال: ${money(k.avgEarnPerActiveDay)}`} />
        <Stat icon="film" tone="cyan" label="ثانیه انجام‌شده" value={sec(k.sec)} unit="ثانیه" trend={trendOf(k.sec, s.prev?.sec)} sub={<><bdi dir="ltr">{clock(k.sec)}</bdi>{k.frames > 0 ? ` · ${num(k.frames)} فریم` : ` · ${longDur(k.sec)}`}</>} />
        <Stat icon="checkAll" tone="violet" label="فایل‌های انجام‌شده" value={num(k.files)} unit="فایل" trend={trendOf(k.files, s.prev?.files)} sub={`میانگین ${num(k.files / Math.max(1, k.activeDays), 1)} فایل در روز فعال`} />
        <Stat icon="calendar" tone="blue" label="روزهای فعال" value={num(k.activeDays)} unit={`از ${num(k.nDays)} روز`} sub={`${num((k.activeDays / k.nDays) * 100)}٪ روزها کار ثبت شده`} />
        <Stat icon="trend" tone="amber" label="میانگین هر روز فعال" value={sec(k.avgPerActiveDay)} unit="ثانیه" sub={`میانگین کل روزها: ${sec(k.avgPerDay)} ثانیه`} />
        <Stat icon="trophy" tone="pink" label="بهترین روز" value={k.bestDay && k.bestDay.sec > 0 ? sec(k.bestDay.sec) : '—'} unit={k.bestDay && k.bestDay.sec > 0 ? 'ثانیه' : ''} sub={k.bestDay && k.bestDay.sec > 0 ? `${fmtWeekday(k.bestDay.date)} ${fmtDateLong(k.bestDay.date)} · ${money(k.bestDay.cost)} ${TOMAN}` : 'هنوز ثبت نشده'} />
      </div>

      <Card
        title="روند روزانه"
        icon="trend"
        actions={
          <Segmented
            value={metric}
            onChange={setMetric}
            options={[
              { value: 'sec', label: 'ثانیه' },
              { value: 'frames', label: 'فریم' },
              { value: 'cost', label: 'درآمد' },
              { value: 'files', label: 'فایل' },
            ]}
          />
        }
      >
        <div className="muted small chart-unit">{metric === 'cost' ? dAxis.unit : dAxis.unit} · {s.range.label}</div>
        <AreaChart data={dailyData} height={270} hue={metric === 'cost' ? 152 : metric === 'sec' ? 262 : 190} fmt={dAxis.fmt} tipFmt={(v) => (metric === 'cost' ? money(v) : num(v, 1))} />
      </Card>

      <div className="grid-2 eq">
        <Card
          title="عملکرد ماهانه (۱۲ ماه اخیر)"
          icon="calendar"
          actions={
            <Segmented
              value={monthMetric}
              onChange={setMonthMetric}
              options={[
                { value: 'cost', label: 'درآمد' },
                { value: 'sec', label: 'ثانیه' },
                { value: 'frames', label: 'فریم' },
                { value: 'files', label: 'فایل' },
              ]}
            />
          }
        >
          <div className="muted small chart-unit">{mAxis.unit}</div>
          <BarChart data={monthData} height={250} hue={monthMetric === 'cost' ? 152 : 262} fmt={mAxis.fmt} labelEvery={1} />
        </Card>
        <Card title="درآمد تجمعی" icon="coin">
          <div className="muted small chart-unit">{cAxis.unit} · {s.range.label}</div>
          <AreaChart data={cumData} height={250} hue={152} fmt={cAxis.fmt} tipFmt={(v) => money(v)} />
        </Card>
      </div>

      <Card title="تقویم فعالیت (۲۷ هفته اخیر)" icon="flame">
        <Heatmap cols={s.heat.cols} max={s.heat.max} fmtTip={(c) => (c.files ? `${sec(c.sec)} ثانیه${c.frames ? ` · ${num(c.frames)} فریم` : ''} · ${num(c.files)} فایل · ${money(c.cost)} ${TOMAN}` : 'بدون فعالیت')} />
        <div className="streaks">
          <div><Icon name="flame" size={16} /> روزهای متوالی فعلی: <b>{num(t.streak.current)} روز</b></div>
          <div><Icon name="trophy" size={16} /> بیشترین روزهای متوالی: <b>{num(t.streak.longest)} روز</b></div>
          <div><Icon name="calendar" size={16} /> مجموع روزهای فعال: <b>{num(t.activeDays)}</b></div>
        </div>
      </Card>

      <div className="grid-3">
        <Card title="توزیع بر اساس روز هفته" icon="calendar">
          <BarChart data={weekdayData} height={210} hue={212} fmt={(v) => num(v)} />
          <p className="muted small insight">{bestWd ? `پرکارترین روز هفته: ${WEEKDAYS[bestWd.i]} (${sec(bestWd.v)} ثانیه)` : 'داده‌ای نیست'}</p>
        </Card>
        <Card title="توزیع بر اساس ساعت" icon="clock">
          <BarChart data={hourData} height={210} hue={36} fmt={(v) => num(v)} labelEvery={3} />
          <p className="muted small insight">{bestHour ? `پرکارترین ساعت: ${num(bestHour.i)} تا ${num(bestHour.i + 1)} (${sec(bestHour.v)} ثانیه)` : 'داده‌ای نیست'}</p>
        </Card>
        <Card title="طول کلیپ‌ها" icon="film">
          <BarChart data={clipData} height={210} hue={330} fmt={(v) => num(v)} unitLabel="فایل" />
          <p className="muted small insight">میانگین طول کلیپ: {sec(s.clips.avg)} ثانیه · مجموع {num(s.clips.count)} فایل</p>
        </Card>
      </div>

      <div className="grid-3">
        <Card title="سهم هر پروژه از کل مبلغ" icon="layers">
          <div className="donut-row">
            <Donut segments={valueSegs} size={180} thickness={24}>
              <small>مبلغ کل</small>
              <b>{compactMoney(f.totalCost)}</b>
              <small>{TOMAN}</small>
            </Donut>
            <ul className="legend">
              {valueSegs.map((x) => (
                <li key={x.label}>
                  <i style={{ background: x.color }} />
                  <span className="ellipsis" title={x.label}>{x.label}</span>
                </li>
              ))}
            </ul>
          </div>
        </Card>
        <Card title="وضعیت مالی" icon="wallet">
          <div className="donut-row">
            <Donut segments={paySegs} size={180} thickness={24}>
              <small>کسب‌شده</small>
              <b>{compactMoney(f.earned)}</b>
              <small>{TOMAN}</small>
            </Donut>
            <ul className="legend">
              {paySegs.map((x) => (
                <li key={x.label}>
                  <i style={{ background: x.color }} />
                  <span>{x.label}</span>
                  <b>{compactMoney(x.value)}</b>
                </li>
              ))}
            </ul>
          </div>
        </Card>
        <Card title="وضعیت پروژه‌ها" icon="target">
          <div className="donut-row">
            <Donut
              size={180}
              thickness={24}
              segments={[
                { label: 'تمام‌شده', value: doneRows.length, color: 'hsl(152 70% 52%)' },
                { label: 'در حال انجام', value: activeRows.filter((r) => r.m.doneFiles > 0).length, color: 'hsl(262 90% 68%)' },
                { label: 'شروع نشده', value: activeRows.filter((r) => r.m.doneFiles === 0).length, color: 'hsl(240 10% 50%)' },
              ]}
            >
              <small>پروژه‌ها</small>
              <b>{num(projects.length)}</b>
            </Donut>
            <ul className="legend">
              <li><i style={{ background: 'hsl(152 70% 52%)' }} /><span>تمام‌شده</span><b>{num(doneRows.length)}</b></li>
              <li><i style={{ background: 'hsl(262 90% 68%)' }} /><span>در حال انجام</span><b>{num(activeRows.filter((r) => r.m.doneFiles > 0).length)}</b></li>
              <li><i style={{ background: 'hsl(240 10% 50%)' }} /><span>شروع نشده</span><b>{num(activeRows.filter((r) => r.m.doneFiles === 0).length)}</b></li>
            </ul>
          </div>
        </Card>
      </div>

      {s.productivity.totalWorkSec > 0 && (
        <Card title="بهره‌وری و درآمد ساعتی واقعی" icon="clock">
          <div className="grid-stats" style={{ marginBottom: 18 }}>
            <Stat
              icon="clock"
              tone="blue"
              label="مجموع زمان کار ثبت‌شده"
              value={num(s.productivity.totalWorkSec / 3600, 1)}
              unit="ساعت"
              sub={`${longDur(s.productivity.totalWorkSec)} · ${num(s.productivity.sessions)} جلسه`}
            />
            <Stat
              icon="coin"
              tone="green"
              label="میانگین درآمد ساعتی واقعی"
              value={money(s.productivity.avgHourlyIncome)}
              unit={`${TOMAN} / ساعت`}
              sub="بر اساس زمان‌های ثبت‌شده با تایمر"
            />
            <Stat
              icon="trend"
              tone="cyan"
              label="سرعت انجام کار"
              value={sec(s.productivity.avgSecPerHour)}
              unit="ثانیه ویدیو / ساعت"
              sub="میانگین خروجی در هر ساعت کار واقعی"
            />
          </div>
          {s.productivity.timedRows.length > 0 && (
            <HBars
              hue={152}
              items={s.productivity.timedRows.map((r) => ({
                label: r.p.name,
                value: r.hourlyIncome,
                hue: hueOf(r.p.name),
                display: `${money(r.hourlyIncome)} ${TOMAN}/ساعت`,
                sub: `${longDur(r.workSec)} کار · ${sec(r.secPerHour)} ثانیه/ساعت · نرخ پروژه: ${money(r.ratePerMin)}/دقیقه`,
              }))}
            />
          )}
        </Card>
      )}

      <div className="grid-2 eq">
        <Card title="مقایسه پروژه‌ها" icon="layers">
          <div className="proj-compare">
            {byValue.map((r) => {
              const h = hueOf(r.p.name);
              const total = Math.max(...byValue.map((x) => x.m.totalCost), 1);
              return (
                <div key={r.p.id} className="pc-row" onClick={() => go('project', r.p.id)}>
                  <div className="pc-top">
                    <span className="ellipsis" title={r.p.name}>{r.p.name}</span>
                    <span className="muted small">
                      <b className="money-text">{compactMoney(r.m.earned)}</b> / {compactMoney(r.m.totalCost)}
                    </span>
                  </div>
                  <div className="pc-track" style={{ width: `${(r.m.totalCost / total) * 100}%`, '--h': h }}>
                    <div className="pc-fill" style={{ width: `${r.m.progress * 100}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
        <Card title="بار کاری جدید هر ماه" icon="download">
          <div className="muted small chart-unit">ثانیه‌های ویدیوی اضافه‌شده</div>
          <BarChart data={intakeData} height={250} hue={190} fmt={(v) => num(v)} />
        </Card>
      </div>

      <div className="grid-2">
        <Card title="سرعت و پیش‌بینی پروژه‌های فعال" icon="hourglass" pad={false} className="span-2">
          {activeRows.length === 0 ? (
            <div className="card-body"><p className="muted">همه پروژه‌ها تمام شده‌اند 🎉</p></div>
          ) : (
            <div className="table-scroll">
              <table className="table compact">
                <thead>
                  <tr>
                    <th>پروژه</th>
                    <th style={{ minWidth: 112 }}>پیشرفت</th>
                    <th>مانده</th>
                    <th>سرعت (ث/روز)</th>
                    <th>پیش‌بینی پایان</th>
                    <th>مهلت</th>
                    <th>وضعیت</th>
                  </tr>
                </thead>
                <tbody>
                  {activeRows.map((r) => {
                    const late = r.deadlineDays != null && r.etaDays != null && r.etaDays > r.deadlineDays;
                    return (
                      <tr key={r.p.id} className="clickable" onClick={() => go('project', r.p.id)}>
                        <td>
                          <div className="cell-name">
                            <ProjectAvatar name={r.p.name} size={30} />
                            <b className="ellipsis" dir="auto" title={r.p.name}>{r.p.name}</b>
                          </div>
                        </td>
                        <td>
                          <div className="pp">
                            <Progress value={r.m.progress} hue={hueOf(r.p.name)} height={7} />
                            <span className="pp-num">{num(r.m.progress * 100)}٪</span>
                          </div>
                        </td>
                        <td>{sec(r.m.remainSec)} ث</td>
                        <td>{r.recentPace > 0 ? sec(r.recentPace) : r.pace > 0 ? sec(r.pace) : '—'}</td>
                        <td>{r.etaDate ? `${fmtDateLong(r.etaDate)} (${relDays(r.etaDays)})` : '—'}</td>
                        <td>{r.p.deadline ? `${fmtDateLong(r.p.deadline)} (${relDays(r.deadlineDays)})` : '—'}</td>
                        <td>
                          {r.deadlineDays != null && r.deadlineDays < 0 ? <Badge tone="red" icon="alert">دیرکرد</Badge> : late ? <Badge tone="amber" icon="alert">در خطر دیرکرد</Badge> : r.p.deadline ? <Badge tone="green" icon="check">طبق برنامه</Badge> : <Badge tone="neutral">—</Badge>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      <div className="grid-3">
        <Card title="اطلاعات مالی" icon="coin">
          <ul className="kv">
            <li><span>مجموع مبلغ همه پروژه‌ها</span><b>{money(f.totalCost)} {TOMAN}</b></li>
            <li><span>درآمد کسب‌شده</span><b className="money-text">{money(f.earned)} {TOMAN}</b></li>
            <li><span>درآمد باقی‌مانده</span><b className="amber-text">{money(f.remainCost)} {TOMAN}</b></li>
            <li><span>دریافت‌شده</span><b>{money(f.received)} {TOMAN}</b></li>
            <li><span>{f.outstanding >= 0 ? 'طلب پرداخت‌نشده' : 'پیش‌دریافت'}</span><b className="amber-text">{money(Math.abs(f.outstanding))} {TOMAN}</b></li>
            <li><span>میانگین نرخ هر دقیقه</span><b>{money(f.avgRate)} {TOMAN}</b></li>
            <li><span>نرخ وزنی (بر اساس زمان)</span><b>{money(f.weightedRate)} {TOMAN}</b></li>
            <li><span>کمترین / بیشترین نرخ</span><b>{money(f.minRate)} / {money(f.maxRate)}</b></li>
            <li><span>میانگین ارزش هر پروژه</span><b>{money(f.avgProjectValue)} {TOMAN}</b></li>
          </ul>
        </Card>
        <Card title="رکوردها و میانگین‌ها" icon="trophy">
          <ul className="kv">
            <li><span>بهترین روز (همه زمان‌ها)</span><b>{t.bestDay ? `${sec(t.bestDay.sec)} ثانیه · ${fmtDayMonth(new Date(`${t.bestDay.day}T12:00:00`))}` : '—'}</b></li>
            <li><span>میانگین روزانه از شروع</span><b>{sec(t.avgSecPerCalendarDay)} ثانیه</b></li>
            <li><span>میانگین درآمد روزانه</span><b>{money(t.avgEarnPerCalendarDay)} {TOMAN}</b></li>
            <li><span>طولانی‌ترین کلیپ</span><b>{s.clips.longest ? <>{sec(s.clips.longest.f.durationSec)} ثانیه · <bdi dir="ltr">{s.clips.longest.f.name}</bdi></> : '—'}</b></li>
            <li><span>کوتاه‌ترین کلیپ</span><b>{s.clips.shortest ? <>{sec(s.clips.shortest.f.durationSec)} ثانیه · <bdi dir="ltr">{s.clips.shortest.f.name}</bdi></> : '—'}</b></li>
            <li><span>میانگین طول کلیپ</span><b>{sec(s.clips.avg)} ثانیه</b></li>
            <li><span>مجموع ثانیه‌های انجام‌شده</span><b>{sec(t.sec)} ثانیه</b></li>
            <li><span>مجموع فریم‌های انجام‌شده</span><b>{t.frames > 0 ? `${num(t.frames)} فریم` : '—'}</b></li>
            <li><span>مجموع فایل‌های انجام‌شده</span><b>{num(t.events)}</b></li>
            <li><span>اولین ثبت کار</span><b>{t.firstEvent ? fmtDateLong(t.firstEvent) : '—'}</b></li>
          </ul>
        </Card>
        <Card title="زمان تکمیل پروژه‌ها و پیش‌بینی کلی" icon="hourglass">
          <ul className="kv">
            <li><span>پروژه‌های تمام‌شده</span><b>{num(s.completion.count)}</b></li>
            <li><span>میانگین مدت انجام یک پروژه</span><b>{s.completion.count ? `${num(s.completion.avgDays, 1)} روز` : '—'}</b></li>
            <li><span>سریع‌ترین پروژه</span><b>{s.completion.fastest ? `${num(s.completion.fastest.daysToFinish)} روز · ${s.completion.fastest.p.name}` : '—'}</b></li>
            <li><span>طولانی‌ترین پروژه</span><b>{s.completion.slowest ? `${num(s.completion.slowest.daysToFinish)} روز · ${s.completion.slowest.p.name}` : '—'}</b></li>
            <li><span>ثانیه‌ی باقی‌مانده کل</span><b>{sec(s.forecast.remainSec)} ثانیه</b></li>
            <li><span>سرعت ۳۰ روز اخیر</span><b>{sec(s.forecast.pace30)} ثانیه/روز</b></li>
            <li><span>پیش‌بینی اتمام همه کارها</span><b>{s.forecast.date ? `${fmtDateLong(s.forecast.date)} (${relDays(s.forecast.days)})` : '—'}</b></li>
          </ul>
        </Card>
      </div>
    </div>
  );
}
