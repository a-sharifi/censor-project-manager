import React, { useMemo, useState } from 'react';
import { useStore } from '../lib/store.jsx';
import { metrics } from '../lib/calc.js';
import { Button, Card, Empty, Icon, Progress, Ring, Segmented } from '../components/ui.jsx';
import { ProjectAvatar, StatusBadge, DeadlineBadge } from '../components/shared.jsx';
import { PageHead } from './OverviewPage.jsx';
import { fmtDate, hueOf, money, num, sec, TOMAN } from '../lib/format.js';

export default function ProjectsPage({ go, openImport }) {
  const { state } = useStore();
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('all');
  const [sort, setSort] = useState('new');

  const rows = useMemo(() => {
    let r = state.projects.map((p) => ({ p, m: metrics(p) }));
    if (q.trim()) {
      const s = q.trim().toLowerCase();
      r = r.filter(({ p }) => p.name.toLowerCase().includes(s) || (p.client || '').toLowerCase().includes(s));
    }
    if (filter === 'active') r = r.filter(({ m }) => !m.isDone);
    if (filter === 'done') r = r.filter(({ m }) => m.isDone);
    const by = {
      new: (a, b) => new Date(b.p.createdAt) - new Date(a.p.createdAt),
      old: (a, b) => new Date(a.p.createdAt) - new Date(b.p.createdAt),
      progress: (a, b) => b.m.progress - a.m.progress,
      remain: (a, b) => b.m.remainSec - a.m.remainSec,
      earn: (a, b) => b.m.totalCost - a.m.totalCost,
      name: (a, b) => a.p.name.localeCompare(b.p.name, 'fa'),
    };
    return r.sort(by[sort]);
  }, [state.projects, q, filter, sort]);

  const nActive = state.projects.filter((p) => !metrics(p).isDone).length;

  return (
    <div className="page">
      <PageHead
        title="پروژه‌ها"
        sub={`${num(state.projects.length)} پروژه · ${num(nActive)} فعال`}
        actions={
          <Button variant="primary" icon="plus" onClick={openImport}>
            پروژه جدید
          </Button>
        }
      />

      <div className="toolbar">
        <div className="search">
          <Icon name="search" size={17} />
          <input placeholder="جستجوی پروژه یا کارفرما…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <Segmented
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'all', label: 'همه' },
            { value: 'active', label: 'فعال' },
            { value: 'done', label: 'تمام‌شده' },
          ]}
        />
        <select className="select" value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="new">جدیدترین</option>
          <option value="old">قدیمی‌ترین</option>
          <option value="progress">بیشترین پیشرفت</option>
          <option value="remain">بیشترین زمان باقی‌مانده</option>
          <option value="earn">بیشترین مبلغ</option>
          <option value="name">نام</option>
        </select>
      </div>

      {state.projects.length === 0 ? (
        <Card>
          <Empty icon="folder" title="پروژه‌ای وجود ندارد" hint="فایل RAR / ZIP را بکشید و رها کنید یا دکمه پروژه جدید را بزنید.">
            <Button variant="primary" icon="plus" onClick={openImport}>
              پروژه جدید
            </Button>
          </Empty>
        </Card>
      ) : rows.length === 0 ? (
        <Card>
          <Empty icon="search" title="موردی پیدا نشد" hint="عبارت جستجو یا فیلتر را تغییر دهید." />
        </Card>
      ) : (
        <div className="cards">
          {rows.map(({ p, m }) => {
            const h = hueOf(p.name);
            return (
              <article key={p.id} className="pcard" style={{ '--h': h }} onClick={() => go('project', p.id)}>
                <div className="pcard-glow" />
                <header>
                  <ProjectAvatar name={p.name} size={44} />
                  <div className="pcard-title">
                    <h3 title={p.name}>{p.name}</h3>
                    <small className="muted">
                      {p.client ? `${p.client} · ` : ''}
                      {money(p.rate)} {TOMAN} / دقیقه
                    </small>
                  </div>
                  <Ring value={m.progress} size={58} thickness={6} hue={h} id={`pc${p.id}`}>
                    <b style={{ fontSize: 13 }}>{num(m.progress * 100)}٪</b>
                  </Ring>
                </header>
                <Progress value={m.progress} hue={h} height={7} />
                <div className="pcard-grid">
                  <div>
                    <span>فایل‌ها</span>
                    <b>
                      {num(m.doneFiles)} / {num(m.nFiles)}
                    </b>
                  </div>
                  <div>
                    <span>انجام‌شده</span>
                    <b>{sec(m.doneSec)} ث{m.totalFrames > 0 ? ` · ${num(m.doneFrames)} ف` : ''}</b>
                  </div>
                  <div>
                    <span>باقی‌مانده</span>
                    <b>{sec(m.remainSec)} ث{m.totalFrames > 0 ? ` · ${num(m.remainFrames)} ف` : ''}</b>
                  </div>
                  <div>
                    <span>درآمد کسب‌شده</span>
                    <b className="money-text">{money(m.earned)}</b>
                  </div>
                  <div>
                    <span>درآمد باقی‌مانده</span>
                    <b className="amber-text">{money(m.remainCost)}</b>
                  </div>
                  <div>
                    <span>{m.isDone ? 'پایان' : 'شروع'}</span>
                    <b>{fmtDate(m.isDone ? p.finishedAt : p.createdAt)}</b>
                  </div>
                </div>
                <footer>
                  <StatusBadge m={m} />
                  <DeadlineBadge project={p} m={m} />
                </footer>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
