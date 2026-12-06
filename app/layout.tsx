import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "FocusFlow — Pomodoro Focus Timer with Tasks & Stats",
  description:
    "A free Pomodoro focus timer: 25-minute focus sessions, smart breaks, tasks with pomodoro counts, daily streaks and a weekly focus chart. No sign-up, 100% client-side — your data never leaves your browser.",
  keywords: [
    "pomodoro timer",
    "focus timer",
    "pomodoro technique",
    "deep work timer",
    "productivity timer",
    "focus tracker",
    "study timer",
  ],
  openGraph: {
    title: "FocusFlow — Pomodoro Focus Timer with Tasks & Stats",
    description:
      "Focus in 25-minute sprints, track tasks and streaks, and see your week of deep work at a glance. Free, no sign-up.",
    type: "website",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-slate-50 text-slate-900 antialiased">{children}</body>
    </html>
  );
}
