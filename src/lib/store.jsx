import React, { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { api } from './api.js';
import { invoicePaid, invoiceRemaining, invoiceStatus, uid } from './calc.js';
import { setDigits } from './format.js';

const DEFAULT_SETTINGS = {
  theme: 'dark',
  digits: 'fa',
  defaultRate: 0,
  dailyGoalSec: 60,
  // invoice / business profile
  bizName: '',
  bizPhone: '',
  bizPayInfo: '',
  invoiceNote: 'از اعتماد شما سپاسگزاریم.',
  invoiceSeq: 1,
};

const initialState = { version: 1, settings: DEFAULT_SETTINGS, projects: [], invoices: [], workSessions: [] };

const now = () => new Date().toISOString();

function syncFinish(p) {
  const all = p.files.length > 0 && p.files.every((f) => f.done);
  if (all && !p.finishedAt) {
    const last = p.files.reduce((m, f) => (f.doneAt && f.doneAt > m ? f.doneAt : m), '');
    return { ...p, finishedAt: last || now() };
  }
  if (!all && p.finishedAt) return { ...p, finishedAt: null };
  return p;
}

const mapProject = (state, id, fn) => ({
  ...state,
  projects: state.projects.map((p) => (p.id === id ? syncFinish(fn(p)) : p)),
});

function syncInvoice(inv) {
  const paid = invoicePaid(inv);
  const payable = invoiceRemaining(inv);
  const status = invoiceStatus(inv);
  return { ...inv, paid, payable, status };
}

function reducer(state, a) {
  switch (a.type) {
    case 'load':
      return a.data;
    case 'settings':
      return { ...state, settings: { ...state.settings, ...a.patch } };
    case 'addProject': {
      const p = syncFinish({
        id: a.project.id || uid(),
        name: a.project.name,
        rate: a.project.rate || 0,
        client: a.project.client || '',
        notes: a.project.notes || '',
        source: a.project.source || '',
        createdAt: a.project.createdAt || now(),
        finishedAt: null,
        deadline: a.project.deadline || null,
        payments: [],
        files: a.project.files.map((f) => ({
          id: uid(),
          name: f.name,
          folder: f.folder || '',
          size: f.size || 0,
          durationSec: f.durationSec || 0,
          frames: f.frames || 0,
          fps: f.fps || 0,
          done: false,
          doneAt: null,
          note: '',
        })),
      });
      return { ...state, projects: [p, ...state.projects] };
    }
    case 'updateProject':
      return mapProject(state, a.id, (p) => ({ ...p, ...a.patch }));
    case 'deleteProject':
      return { ...state, projects: state.projects.filter((p) => p.id !== a.id) };
    case 'setDone':
      return mapProject(state, a.id, (p) => {
        const ids = new Set(a.fileIds);
        return {
          ...p,
          files: p.files.map((f) =>
            ids.has(f.id) && f.done !== a.done ? { ...f, done: a.done, doneAt: a.done ? a.at || now() : null } : f,
          ),
        };
      });
    case 'updateFile':
      return mapProject(state, a.id, (p) => ({
        ...p,
        files: p.files.map((f) => (f.id === a.fileId ? { ...f, ...a.patch } : f)),
      }));
    case 'addFile':
      return mapProject(state, a.id, (p) => ({
        ...p,
        files: [...p.files, { id: uid(), folder: '', size: 0, frames: 0, fps: 0, done: false, doneAt: null, note: '', ...a.file }],
      }));
    case 'deleteFiles':
      return mapProject(state, a.id, (p) => {
        const ids = new Set(a.fileIds);
        return { ...p, files: p.files.filter((f) => !ids.has(f.id)) };
      });
    case 'addPayment':
      return mapProject(state, a.id, (p) => ({
        ...p,
        payments: [...(p.payments || []), { id: uid(), amount: a.amount, date: a.date || now(), note: a.note || '' }],
      }));
    case 'deletePayment':
      return mapProject(state, a.id, (p) => ({ ...p, payments: (p.payments || []).filter((x) => x.id !== a.paymentId) }));
    case 'addInvoice':
      return {
        ...state,
        settings: { ...state.settings, invoiceSeq: (state.settings.invoiceSeq || 1) + 1 },
        invoices: [syncInvoice({ payments: [], ...a.invoice }), ...state.invoices],
      };
    case 'updateInvoice':
      return { ...state, invoices: state.invoices.map((i) => (i.id === a.id ? syncInvoice({ ...i, ...a.patch }) : i)) };
    case 'deleteInvoice':
      return { ...state, invoices: state.invoices.filter((i) => i.id !== a.id) };
    case 'addInvoicePayment':
      return {
        ...state,
        invoices: state.invoices.map((i) =>
          i.id === a.invoiceId
            ? syncInvoice({ ...i, payments: [...(i.payments || []), { id: uid(), amount: a.amount, date: a.date || now(), note: a.note || '' }] })
            : i,
        ),
      };
    case 'deleteInvoicePayment':
      return {
        ...state,
        invoices: state.invoices.map((i) =>
          i.id === a.invoiceId
            ? syncInvoice({ ...i, payments: (i.payments || []).filter((x) => x.id !== a.paymentId) })
            : i,
        ),
      };
    case 'addWorkSession': {
      const s = a.session;
      return {
        ...state,
        workSessions: [s, ...(state.workSessions || [])],
        projects: s.fileId
          ? state.projects.map((p) =>
              p.id !== s.projectId
                ? p
                : {
                    ...p,
                    files: p.files.map((f) => (f.id === s.fileId ? { ...f, workSec: (f.workSec || 0) + s.durationSec } : f)),
                  },
            )
          : state.projects,
      };
    }
    case 'deleteWorkSession': {
      const target = (state.workSessions || []).find((x) => x.id === a.id);
      return {
        ...state,
        workSessions: (state.workSessions || []).filter((x) => x.id !== a.id),
        projects:
          target && target.fileId
            ? state.projects.map((p) =>
                p.id !== target.projectId
                  ? p
                  : {
                      ...p,
                      files: p.files.map((f) =>
                        f.id === target.fileId ? { ...f, workSec: Math.max(0, (f.workSec || 0) - target.durationSec) } : f,
                      ),
                    },
              )
            : state.projects,
      };
    }
    case 'reset':
      return { ...initialState, settings: state.settings };
    default:
      return state;
  }
}

function normalize(d) {
  if (!d || typeof d !== 'object') return initialState;
  return {
    version: 1,
    settings: { ...DEFAULT_SETTINGS, ...(d.settings || {}) },
    invoices: Array.isArray(d.invoices)
      ? d.invoices.map((i) =>
          syncInvoice({
            payments: [],
            projectIds: Array.isArray(i.projectIds) ? i.projectIds : i.projectId ? [i.projectId] : [],
            ...i,
          }),
        )
      : [],
    workSessions: Array.isArray(d.workSessions) ? d.workSessions : [],
    projects: (d.projects || []).map((p) => ({
      payments: [],
      files: [],
      client: '',
      notes: '',
      deadline: null,
      finishedAt: null,
      ...p,
    })),
  };
}

const Ctx = createContext(null);
export const useStore = () => useContext(Ctx);

export function StoreProvider({ children }) {
  const [state, dispatch] = useReducer(reducer, initialState);
  const [ready, setReady] = useState(false);
  const [toasts, setToasts] = useState([]);
  const timer = useRef(null);
  const latest = useRef(state);
  latest.current = state;

  useEffect(() => {
    (async () => {
      const d = normalize(await api.load());
      dispatch({ type: 'load', data: d });
      setReady(true);
    })();
  }, []);

  // settings side-effects (theme + digits)
  useEffect(() => {
    document.documentElement.dataset.theme = state.settings.theme;
    setDigits(state.settings.digits);
  }, [state.settings.theme, state.settings.digits]);

  // debounced persistence
  useEffect(() => {
    if (!ready) return undefined;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => api.save(state), 250);
    return () => clearTimeout(timer.current);
  }, [state, ready]);

  useEffect(() => {
    const flush = () => {
      if (ready) api.save(latest.current);
    };
    window.addEventListener('beforeunload', flush);
    return () => window.removeEventListener('beforeunload', flush);
  }, [ready]);

  const toast = useCallback((msg, kind = 'ok', action) => {
    const id = uid();
    setToasts((t) => [...t, { id, msg, kind, action }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), action ? 6000 : 3200);
  }, []);

  /* ----- live work timer ----- */
  const [activeTimer, setActiveTimer] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('roto-active-timer') || 'null');
    } catch {
      return null;
    }
  });
  const [timerSec, setTimerSec] = useState(0);

  const calcElapsed = useCallback((t) => {
    if (!t) return 0;
    return (t.elapsedSec || 0) + (t.running ? Math.max(0, Math.floor((Date.now() - t.startedAt) / 1000)) : 0);
  }, []);

  useEffect(() => {
    try {
      if (activeTimer) localStorage.setItem('roto-active-timer', JSON.stringify(activeTimer));
      else localStorage.removeItem('roto-active-timer');
    } catch {}
    setTimerSec(calcElapsed(activeTimer));
    if (!activeTimer?.running) return undefined;
    const iv = setInterval(() => setTimerSec(calcElapsed(activeTimer)), 1000);
    return () => clearInterval(iv);
  }, [activeTimer, calcElapsed]);

  const stopTimer = useCallback(
    (save = true) => {
      if (!activeTimer) return;
      const dur = calcElapsed(activeTimer);
      if (save && dur >= 1) {
        dispatch({
          type: 'addWorkSession',
          session: {
            id: uid(),
            projectId: activeTimer.projectId,
            fileId: activeTimer.fileId || null,
            fileName: activeTimer.fileName || '',
            startedAt: new Date(activeTimer.firstStartedAt || Date.now() - dur * 1000).toISOString(),
            endedAt: new Date().toISOString(),
            durationSec: dur,
          },
        });
        toast(`زمان کار ثبت شد (${Math.max(1, Math.round(dur / 60))} دقیقه)`);
      }
      setActiveTimer(null);
    },
    [activeTimer, calcElapsed, toast],
  );

  const startTimer = useCallback(
    (project, file = null) => {
      if (activeTimer) {
        const dur = calcElapsed(activeTimer);
        if (dur >= 5) {
          dispatch({
            type: 'addWorkSession',
            session: {
              id: uid(),
              projectId: activeTimer.projectId,
              fileId: activeTimer.fileId || null,
              fileName: activeTimer.fileName || '',
              startedAt: new Date(activeTimer.firstStartedAt || Date.now() - dur * 1000).toISOString(),
              endedAt: new Date().toISOString(),
              durationSec: dur,
            },
          });
        }
      }
      const ts = Date.now();
      setActiveTimer({
        projectId: project.id,
        projectName: project.name,
        fileId: file?.id || null,
        fileName: file?.name || '',
        firstStartedAt: ts,
        startedAt: ts,
        elapsedSec: 0,
        running: true,
      });
    },
    [activeTimer, calcElapsed],
  );

  const pauseTimer = useCallback(() => {
    setActiveTimer((t) => (t && t.running ? { ...t, elapsedSec: calcElapsed(t), running: false } : t));
  }, [calcElapsed]);

  const resumeTimer = useCallback(() => {
    setActiveTimer((t) => (t && !t.running ? { ...t, startedAt: Date.now(), running: true } : t));
  }, []);

  const value = useMemo(
    () => ({
      state,
      dispatch,
      ready,
      toast,
      toasts,
      replaceAll: (d) => dispatch({ type: 'load', data: normalize(d) }),
      activeTimer,
      timerSec,
      startTimer,
      pauseTimer,
      resumeTimer,
      stopTimer,
    }),
    [state, ready, toast, toasts, activeTimer, timerSec, startTimer, pauseTimer, resumeTimer, stopTimer],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
