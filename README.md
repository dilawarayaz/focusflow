# FocusFlow — Pomodoro Focus Timer with Tasks & Stats

Stay focused in 25-minute sprints and watch your deep-work habit grow. FocusFlow is a free, fully client-side Pomodoro timer: pick a task, start the ring, and track sessions, streaks and a weekly chart — no sign-up, nothing uploaded.

## Live demo

👉 **https://focusflow-dilawars-projects-825d5766.vercel.app/**

## Features

- **Pomodoro timer** — big countdown ring for Focus (25 min), Short break (5 min) and Long break (15 min), all customizable
- **Start / pause / reset / skip** — the countdown also shows in your browser tab title, so you can work in another tab
- **Tasks with pomodoro counts** — add tasks, set one active, and every finished focus session adds a 🍅 to it
- **Auto-flow** — auto-start breaks, auto-start focus after breaks, long break after every 4 focus sessions
- **Sound + browser notifications** when a session ends (WebAudio beep, no audio files)
- **Stats that motivate** — today's minutes and sessions, current day streak, all-time totals, and a last-7-days focus chart
- **Demo week** — one click loads sample tasks and sessions to see everything in action
- **Export & reset** — download your data as JSON, or clear everything and start fresh
- **100% private** — everything is stored in your browser (localStorage). No account, no tracking, nothing is uploaded.

## Tech stack

- **Next.js 14** (App Router) + **React 18**
- **TypeScript**
- **Tailwind CSS**
- Fully client-side — no backend, no API keys, no database

## Run locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## Build

```bash
npm run build
npm run start
```
