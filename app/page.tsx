"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  DEFAULT_SETTINGS,
  currentStreak,
  dayKey,
  formatClock,
  last7Days,
  minutesForMode,
  modeLabel,
  uid,
  type Mode,
  type SessionRecord,
  type Settings,
  type Task,
} from "../lib/focus";

const STORAGE_KEY = "focusflow-v1";

interface Stored {
  settings: Settings;
  tasks: Task[];
  sessions: SessionRecord[];
  activeTaskId: string | null;
}

function loadStored(): Stored {
  if (typeof window === "undefined") {
    return { settings: DEFAULT_SETTINGS, tasks: [], sessions: [], activeTaskId: null };
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { settings: DEFAULT_SETTINGS, tasks: [], sessions: [], activeTaskId: null };
    const parsed = JSON.parse(raw) as Partial<Stored>;
    return {
      settings: { ...DEFAULT_SETTINGS, ...(parsed.settings ?? {}) },
      tasks: parsed.tasks ?? [],
      sessions: parsed.sessions ?? [],
      activeTaskId: parsed.activeTaskId ?? null,
    };
  } catch {
    return { settings: DEFAULT_SETTINGS, tasks: [], sessions: [], activeTaskId: null };
  }
}

function playBeep() {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    [0, 0.35, 0.7].forEach((delay, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.frequency.value = i === 2 ? 1046 : 880;
      gain.gain.setValueAtTime(0.0001, ctx.currentTime + delay);
      gain.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + delay + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + delay + 0.3);
      osc.start(ctx.currentTime + delay);
      osc.stop(ctx.currentTime + delay + 0.32);
    });
  } catch {
    /* audio not available — ignore */
  }
}

const MODE_STYLES: Record<Mode, { ring: string; chip: string; accent: string; bg: string }> = {
  focus: { ring: "#e11d48", chip: "bg-rose-100 text-rose-700", accent: "bg-rose-600 hover:bg-rose-700", bg: "bg-rose-50" },
  short: { ring: "#059669", chip: "bg-emerald-100 text-emerald-700", accent: "bg-emerald-600 hover:bg-emerald-700", bg: "bg-emerald-50" },
  long: { ring: "#4f46e5", chip: "bg-indigo-100 text-indigo-700", accent: "bg-indigo-600 hover:bg-indigo-700", bg: "bg-indigo-50" },
};

export default function Home() {
  const [hydrated, setHydrated] = useState(false);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [sessions, setSessions] = useState<SessionRecord[]>([]);
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>("focus");
  const [secondsLeft, setSecondsLeft] = useState(DEFAULT_SETTINGS.focusMin * 60);
  const [running, setRunning] = useState(false);
  const [cycleCount, setCycleCount] = useState(0);
  const [newTask, setNewTask] = useState("");
  const [showSettings, setShowSettings] = useState(false);
  const [notice, setNotice] = useState("");
  const [notifState, setNotifState] = useState("default");
  const intervalRef = useRef<number | null>(null);
  const stateRef = useRef({ mode, settings, cycleCount, activeTaskId, tasks });
  stateRef.current = { mode, settings, cycleCount, activeTaskId, tasks };

  // Load persisted state once.
  useEffect(() => {
    const s = loadStored();
    setSettings(s.settings);
    setTasks(s.tasks);
    setSessions(s.sessions);
    setActiveTaskId(s.activeTaskId);
    setSecondsLeft(s.settings.focusMin * 60);
    setHydrated(true);
    if (typeof Notification !== "undefined") setNotifState(Notification.permission);
  }, []);

  // Persist.
  useEffect(() => {
    if (!hydrated) return;
    const data: Stored = { settings, tasks, sessions, activeTaskId };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      /* storage full/blocked — ignore */
    }
  }, [hydrated, settings, tasks, sessions, activeTaskId]);

  // Live tab title.
  useEffect(() => {
    if (!hydrated) return;
    document.title = running
      ? `${formatClock(secondsLeft)} · ${modeLabel(mode)} — FocusFlow`
      : "FocusFlow — Pomodoro Focus Timer";
  }, [hydrated, running, secondsLeft, mode]);

  const totalSeconds = minutesForMode(mode, settings) * 60;
  const progress = totalSeconds > 0 ? 1 - secondsLeft / totalSeconds : 0;

  const finishSession = useCallback((finishedMode: Mode) => {
    const st = stateRef.current;
    const now = new Date();
    const rec: SessionRecord = {
      id: uid(),
      date: dayKey(now),
      mode: finishedMode,
      minutes: minutesForMode(finishedMode, st.settings),
      taskId: finishedMode === "focus" ? st.activeTaskId : null,
      finishedAt: now.getTime(),
    };
    setSessions((prev) => [...prev, rec]);

    let nextMode: Mode = "focus";
    let nextCycle = st.cycleCount;
    let autoStart = false;

    if (finishedMode === "focus") {
      nextCycle = st.cycleCount + 1;
      setCycleCount(nextCycle);
      if (st.activeTaskId) {
        setTasks((prev) =>
          prev.map((t) => (t.id === st.activeTaskId ? { ...t, pomodoros: t.pomodoros + 1 } : t))
        );
      }
      nextMode = nextCycle % st.settings.longBreakAfter === 0 ? "long" : "short";
      autoStart = st.settings.autoStartBreaks;
      setNotice(`Focus session done — ${minutesForMode("focus", st.settings)} minutes of deep work banked. Time for a ${modeLabel(nextMode).toLowerCase()}.`);
    } else {
      nextMode = "focus";
      autoStart = st.settings.autoStartFocus;
      setNotice("Break over — ready for the next focus session?");
    }

    if (st.settings.sound) playBeep();
    if (typeof Notification !== "undefined" && Notification.permission === "granted") {
      try {
        new Notification(
          finishedMode === "focus" ? "Focus session complete" : "Break over",
          { body: finishedMode === "focus" ? `Nice work — take a ${modeLabel(nextMode).toLowerCase()}.` : "Time to focus again." }
        );
      } catch {
        /* ignore */
      }
    }

    setMode(nextMode);
    setSecondsLeft(minutesForMode(nextMode, st.settings) * 60);
    setRunning(autoStart);
  }, []);

  // Tick.
  useEffect(() => {
    if (!running) {
      if (intervalRef.current !== null) {
        window.clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
      return;
    }
    intervalRef.current = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(intervalRef.current ?? 0);
          intervalRef.current = null;
          // Defer the finish so we don't set state inside another setState updater.
          setTimeout(() => finishSession(stateRef.current.mode), 0);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => {
      if (intervalRef.current !== null) window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    };
  }, [running, finishSession]);

  const switchMode = (m: Mode) => {
    setRunning(false);
    setMode(m);
    setSecondsLeft(minutesForMode(m, settings) * 60);
    setNotice("");
  };

  const resetTimer = () => {
    setRunning(false);
    setSecondsLeft(minutesForMode(mode, settings) * 60);
  };

  const skipSession = () => {
    setRunning(false);
    finishSession(mode);
  };

  const addTask = () => {
    const title = newTask.trim();
    if (!title) return;
    const t: Task = { id: uid(), title, done: false, pomodoros: 0, createdAt: Date.now() };
    setTasks((prev) => [t, ...prev]);
    setActiveTaskId(t.id);
    setNewTask("");
  };

  const toggleTaskDone = (id: string) =>
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, done: !t.done } : t)));

  const deleteTask = (id: string) => {
    setTasks((prev) => prev.filter((t) => t.id !== id));
    if (activeTaskId === id) setActiveTaskId(null);
  };

  const loadSampleData = () => {
    const demoTasks: Task[] = [
      { id: uid(), title: "Finish portfolio project", done: false, pomodoros: 6, createdAt: Date.now() },
      { id: uid(), title: "Read 20 pages of a book", done: false, pomodoros: 3, createdAt: Date.now() },
      { id: uid(), title: "Prepare for the interview", done: true, pomodoros: 4, createdAt: Date.now() },
    ];
    const demoSessions: SessionRecord[] = [];
    const today = new Date();
    const counts = [5, 3, 6, 2, 4, 7, 5]; // focus sessions per day, last 7 days
    counts.forEach((n, i) => {
      const d = new Date(today);
      d.setDate(today.getDate() - (6 - i));
      for (let j = 0; j < n; j++) {
        demoSessions.push({
          id: uid(),
          date: dayKey(d),
          mode: "focus",
          minutes: 25,
          taskId: demoTasks[j % demoTasks.length].id,
          finishedAt: d.getTime(),
        });
      }
    });
    setTasks(demoTasks);
    setSessions(demoSessions);
    setActiveTaskId(demoTasks[0].id);
    setNotice("Demo week loaded — explore the timer, tasks and stats, then clear it to start fresh.");
  };

  const exportData = () => {
    const blob = new Blob([JSON.stringify({ settings, tasks, sessions }, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "focusflow-backup.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  const clearAll = () => {
    if (!window.confirm("Delete all tasks, sessions and stats? This cannot be undone.")) return;
    setTasks([]);
    setSessions([]);
    setActiveTaskId(null);
    setCycleCount(0);
    setRunning(false);
    setMode("focus");
    setSecondsLeft(settings.focusMin * 60);
    setNotice("All data cleared — fresh start.");
  };

  const enableNotifications = () => {
    if (typeof Notification === "undefined") return;
    Notification.requestPermission().then((p) => setNotifState(p));
  };

  // ---- Derived stats ----
  const stats = useMemo(() => {
    const todayKey = dayKey(new Date());
    const todayFocus = sessions.filter((s) => s.mode === "focus" && s.date === todayKey);
    const todayMinutes = todayFocus.reduce((a, s) => a + s.minutes, 0);
    const totalFocus = sessions.filter((s) => s.mode === "focus");
    const totalMinutes = totalFocus.reduce((a, s) => a + s.minutes, 0);
    return {
      todayMinutes,
      todaySessions: todayFocus.length,
      totalSessions: totalFocus.length,
      totalMinutes,
      streak: currentStreak(sessions),
      week: last7Days(sessions),
    };
  }, [sessions]);

  const weekMax = Math.max(30, ...stats.week.map((d) => d.minutes));
  const activeTask = tasks.find((t) => t.id === activeTaskId) ?? null;
  const openTasks = tasks.filter((t) => !t.done);
  const doneTasks = tasks.filter((t) => t.done);
  const styles = MODE_STYLES[mode];
  const R = 120;
  const CIRC = 2 * Math.PI * R;

  return (
    <main className="mx-auto min-h-screen max-w-5xl px-4 py-8 sm:px-6">
      <header className="mb-8 text-center">
        <p className="text-sm font-semibold tracking-widest text-rose-600 uppercase">Pomodoro · Deep work · No sign-up</p>
        <h1 className="mt-2 text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
          Focus<span className="text-rose-600">Flow</span>
        </h1>
        <p className="mx-auto mt-3 max-w-xl text-slate-600">
          Work in focused sprints, rest properly, and watch your streaks grow. Pick a task, start the timer,
          and let the ring do the counting.
        </p>
      </header>

      {notice && (
        <div className="mx-auto mb-6 max-w-2xl rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-center text-sm font-medium text-emerald-800">
          {notice}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-5">
        {/* Timer card */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-3">
          <div className="flex flex-wrap justify-center gap-2">
            {(["focus", "short", "long"] as Mode[]).map((m) => (
              <button
                key={m}
                onClick={() => switchMode(m)}
                className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
                  mode === m ? MODE_STYLES[m].chip : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {modeLabel(m)} · {minutesForMode(m, settings)} min
              </button>
            ))}
          </div>

          <div className="relative mx-auto mt-6 h-72 w-72">
            <svg viewBox="0 0 280 280" className="h-full w-full -rotate-90">
              <circle cx="140" cy="140" r={R} fill="none" stroke="#e2e8f0" strokeWidth="14" />
              <circle
                cx="140"
                cy="140"
                r={R}
                fill="none"
                stroke={styles.ring}
                strokeWidth="14"
                strokeLinecap="round"
                strokeDasharray={CIRC}
                strokeDashoffset={CIRC * (1 - progress)}
                className="transition-all duration-1000 ease-linear"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-6xl font-extrabold tabular-nums tracking-tight text-slate-900">
                {formatClock(secondsLeft)}
              </span>
              <span className="mt-2 text-sm font-semibold text-slate-500">
                {activeTask ? `Working on: ${activeTask.title}` : modeLabel(mode)}
              </span>
              <span className="mt-1 text-xs text-slate-400">
                Session {cycleCount + 1} · {cycleCount % settings.longBreakAfter === 0 && cycleCount > 0 ? "long break next" : `${settings.longBreakAfter - (cycleCount % settings.longBreakAfter)} focus to long break`}
              </span>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              onClick={() => setRunning((r) => !r)}
              className={`rounded-full px-8 py-3 text-base font-bold text-white shadow transition ${styles.accent}`}
            >
              {running ? "Pause" : secondsLeft < totalSeconds ? "Resume" : "Start focus"}
            </button>
            <button
              onClick={resetTimer}
              className="rounded-full bg-slate-100 px-5 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-200"
            >
              Reset
            </button>
            <button
              onClick={skipSession}
              className="rounded-full bg-slate-100 px-5 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-200"
              title="Finish this session now and move on"
            >
              Skip →
            </button>
          </div>

          <p className="mt-4 text-center text-xs text-slate-400">
            Tip: the countdown also shows in your browser tab title, so you can keep working in another tab.
          </p>

          <div className="mt-6 border-t border-slate-100 pt-4">
            <button
              onClick={() => setShowSettings((s) => !s)}
              className="text-sm font-semibold text-slate-600 underline decoration-slate-300 underline-offset-4 hover:text-slate-900"
            >
              {showSettings ? "Hide timer settings ▲" : "Timer settings ▼"}
            </button>
            {showSettings && (
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <label className="block text-sm font-medium text-slate-700">
                  Focus length (minutes)
                  <input
                    type="number"
                    min={1}
                    max={120}
                    value={settings.focusMin}
                    onChange={(e) =>
                      setSettings((s) => ({ ...s, focusMin: Math.min(120, Math.max(1, Number(e.target.value) || 25)) }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </label>
                <label className="block text-sm font-medium text-slate-700">
                  Short break (minutes)
                  <input
                    type="number"
                    min={1}
                    max={60}
                    value={settings.shortMin}
                    onChange={(e) =>
                      setSettings((s) => ({ ...s, shortMin: Math.min(60, Math.max(1, Number(e.target.value) || 5)) }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </label>
                <label className="block text-sm font-medium text-slate-700">
                  Long break (minutes)
                  <input
                    type="number"
                    min={1}
                    max={90}
                    value={settings.longMin}
                    onChange={(e) =>
                      setSettings((s) => ({ ...s, longMin: Math.min(90, Math.max(1, Number(e.target.value) || 15)) }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </label>
                <label className="block text-sm font-medium text-slate-700">
                  Long break after (focus sessions)
                  <input
                    type="number"
                    min={2}
                    max={8}
                    value={settings.longBreakAfter}
                    onChange={(e) =>
                      setSettings((s) => ({ ...s, longBreakAfter: Math.min(8, Math.max(2, Number(e.target.value) || 4)) }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </label>
                <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={settings.autoStartBreaks}
                    onChange={(e) => setSettings((s) => ({ ...s, autoStartBreaks: e.target.checked }))}
                    className="h-4 w-4 accent-rose-600"
                  />
                  Auto-start breaks
                </label>
                <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={settings.autoStartFocus}
                    onChange={(e) => setSettings((s) => ({ ...s, autoStartFocus: e.target.checked }))}
                    className="h-4 w-4 accent-rose-600"
                  />
                  Auto-start focus after breaks
                </label>
                <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={settings.sound}
                    onChange={(e) => setSettings((s) => ({ ...s, sound: e.target.checked }))}
                    className="h-4 w-4 accent-rose-600"
                  />
                  Sound when a session ends
                </label>
                <div className="text-sm">
                  {notifState === "granted" ? (
                    <span className="font-medium text-emerald-700">✓ Browser notifications on</span>
                  ) : (
                    <button onClick={enableNotifications} className="font-semibold text-rose-600 underline underline-offset-4">
                      Enable browser notifications
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Tasks + stats */}
        <div className="flex flex-col gap-6 lg:col-span-2">
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-bold text-slate-900">Today&apos;s focus</h2>
            <div className="mt-3 grid grid-cols-3 gap-3 text-center">
              <div className="rounded-xl bg-rose-50 px-2 py-3">
                <p className="text-2xl font-extrabold text-rose-700">{stats.todayMinutes}</p>
                <p className="text-xs font-medium text-slate-500">minutes today</p>
              </div>
              <div className="rounded-xl bg-emerald-50 px-2 py-3">
                <p className="text-2xl font-extrabold text-emerald-700">{stats.todaySessions}</p>
                <p className="text-xs font-medium text-slate-500">sessions today</p>
              </div>
              <div className="rounded-xl bg-amber-50 px-2 py-3">
                <p className="text-2xl font-extrabold text-amber-700">🔥 {stats.streak}</p>
                <p className="text-xs font-medium text-slate-500">day streak</p>
              </div>
            </div>
            <p className="mt-3 text-center text-xs text-slate-400">
              All time: {stats.totalSessions} focus sessions · {Math.floor(stats.totalMinutes / 60)}h {stats.totalMinutes % 60}m of deep work
            </p>

            <h3 className="mt-5 text-sm font-bold text-slate-700">Last 7 days (focus minutes)</h3>
            <div className="mt-2 flex items-end gap-2" style={{ height: 96 }}>
              {stats.week.map((d) => (
                <div key={d.key} className="flex flex-1 flex-col items-center gap-1">
                  <span className="text-[10px] font-semibold text-slate-500">{d.minutes > 0 ? d.minutes : ""}</span>
                  <div
                    className={`w-full rounded-t-md ${d.minutes > 0 ? "bg-rose-500" : "bg-slate-100"}`}
                    style={{ height: `${Math.max(d.minutes > 0 ? 8 : 4, (d.minutes / weekMax) * 64)}px` }}
                    title={`${d.label}: ${d.minutes} min`}
                  />
                  <span className="text-[10px] text-slate-400">{d.label}</span>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-bold text-slate-900">Tasks</h2>
            <p className="text-xs text-slate-500">Pick a task — each finished focus session adds a 🍅 to it.</p>
            <div className="mt-3 flex gap-2">
              <input
                value={newTask}
                onChange={(e) => setNewTask(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && addTask()}
                placeholder="Add a task, e.g. Write the report…"
                className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <button onClick={addTask} className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-bold text-white hover:bg-rose-700">
                Add
              </button>
            </div>

            {tasks.length === 0 && (
              <p className="mt-4 rounded-lg bg-slate-50 px-3 py-3 text-center text-sm text-slate-500">
                No tasks yet. Add one above — or load a demo week below to see everything in action.
              </p>
            )}

            <ul className="mt-3 space-y-2">
              {openTasks.map((t) => (
                <li
                  key={t.id}
                  className={`flex items-center gap-2 rounded-lg border px-3 py-2 ${
                    activeTaskId === t.id ? "border-rose-300 bg-rose-50" : "border-slate-200"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={false}
                    onChange={() => toggleTaskDone(t.id)}
                    className="h-4 w-4 accent-rose-600"
                    aria-label={`Mark ${t.title} done`}
                  />
                  <button onClick={() => setActiveTaskId(t.id)} className="min-w-0 flex-1 text-left" title="Set as active task">
                    <span className="block truncate text-sm font-medium text-slate-800">{t.title}</span>
                    <span className="text-xs text-slate-400">
                      {"🍅".repeat(Math.min(t.pomodoros, 8))} {t.pomodoros} pomodoro{t.pomodoros === 1 ? "" : "s"}
                      {activeTaskId === t.id ? " · active" : ""}
                    </span>
                  </button>
                  <button onClick={() => deleteTask(t.id)} className="text-slate-400 hover:text-rose-600" aria-label={`Delete ${t.title}`}>
                    ✕
                  </button>
                </li>
              ))}
              {doneTasks.map((t) => (
                <li key={t.id} className="flex items-center gap-2 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 opacity-70">
                  <input
                    type="checkbox"
                    checked
                    onChange={() => toggleTaskDone(t.id)}
                    className="h-4 w-4 accent-emerald-600"
                    aria-label={`Reopen ${t.title}`}
                  />
                  <span className="min-w-0 flex-1 truncate text-sm text-slate-500 line-through">{t.title}</span>
                  <span className="text-xs text-slate-400">🍅 {t.pomodoros}</span>
                  <button onClick={() => deleteTask(t.id)} className="text-slate-400 hover:text-rose-600" aria-label={`Delete ${t.title}`}>
                    ✕
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>

      <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900">How the Pomodoro technique works</h2>
        <div className="mt-3 grid gap-3 text-sm text-slate-600 sm:grid-cols-4">
          <div className="rounded-xl bg-slate-50 p-3"><strong className="text-slate-900">1 · Pick a task</strong><br />One clear task, no multitasking.</div>
          <div className="rounded-xl bg-slate-50 p-3"><strong className="text-slate-900">2 · Focus 25 min</strong><br />Work until the ring completes — no phone, no tabs.</div>
          <div className="rounded-xl bg-slate-50 p-3"><strong className="text-slate-900">3 · Break 5 min</strong><br />Stand up, stretch, drink water.</div>
          <div className="rounded-xl bg-slate-50 p-3"><strong className="text-slate-900">4 · Long break</strong><br />After 4 focus sessions, take a 15-minute break.</div>
        </div>
        <div className="mt-5 flex flex-wrap gap-3">
          <button onClick={loadSampleData} className="rounded-full bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700">
            Load a demo week
          </button>
          <button onClick={exportData} className="rounded-full bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-200">
            Export my data (JSON)
          </button>
          <button onClick={clearAll} className="rounded-full bg-slate-100 px-4 py-2 text-sm font-semibold text-rose-600 hover:bg-rose-50">
            Clear all data
          </button>
        </div>
        <p className="mt-4 text-xs text-slate-400">
          100% private — tasks, sessions and stats live only in your browser (localStorage). No account, no tracking, nothing is uploaded.
        </p>
      </section>

      <footer className="mt-8 text-center text-xs text-slate-400">
        FocusFlow — built with Next.js, React, TypeScript &amp; Tailwind CSS · Free forever
      </footer>
    </main>
  );
}
