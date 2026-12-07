"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Clock } from "lucide-react";

const STATUS_STYLES: Record<string, string> = {
  Reported:
    "bg-slate-100 text-slate-700 border-slate-300/70 dark:bg-slate-800/80 dark:text-slate-200 dark:border-slate-700",
  "AI Triaged":
    "bg-violet-100 text-violet-800 border-violet-300/70 dark:bg-violet-950/60 dark:text-violet-200 dark:border-violet-700/60",
  Assigned:
    "bg-sky-100 text-sky-800 border-sky-300/70 dark:bg-sky-950/60 dark:text-sky-200 dark:border-sky-700/60",
  "In Progress":
    "bg-amber-100 text-amber-800 border-amber-300/70 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-700/60",
  Resolved:
    "bg-emerald-100 text-emerald-800 border-emerald-300/70 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-700/60",
  Verified:
    "bg-teal-600 text-white border-teal-500 dark:bg-teal-500 dark:text-slate-950 dark:border-teal-400",
};

const URGENCY_STYLES: Record<string, string> = {
  Critical:
    "bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950/70 dark:text-rose-200 dark:border-rose-700/70",
  High:
    "bg-orange-100 text-orange-800 border-orange-300 dark:bg-orange-950/70 dark:text-orange-200 dark:border-orange-700/70",
  Moderate:
    "bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/50 dark:text-amber-200 dark:border-amber-700/50",
  Low:
    "bg-emerald-50 text-emerald-800 border-emerald-300 dark:bg-emerald-950/50 dark:text-emerald-200 dark:border-emerald-700/50",
};

export function StatusBadge({ status }: { status: string }) {
  const cls = STATUS_STYLES[status] ?? STATUS_STYLES.Reported;
  return (
    <motion.span
      key={status}
      initial={{ scale: 0.9, opacity: 0.7 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ type: "spring", stiffness: 360, damping: 24 }}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold tracking-tight ${cls}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-80" />
      {status}
    </motion.span>
  );
}

export function UrgencyBadge({ urgency }: { urgency: string }) {
  const cls = URGENCY_STYLES[urgency] ?? URGENCY_STYLES.Moderate;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cls}`}
    >
      {urgency === "Critical" && (
        <span className="h-1.5 w-1.5 rounded-full bg-rose-500 animate-ping" />
      )}
      {urgency}
    </span>
  );
}

export function SlaCountdown({
  slaDeadline,
  status,
}: {
  slaDeadline: string | null;
  status: string;
}) {
  const [label, setLabel] = useState<string>("");
  const [overdue, setOverdue] = useState(false);

  useEffect(() => {
    if (!slaDeadline || status === "Resolved" || status === "Verified") return;

    const update = () => {
      const diffMs = new Date(slaDeadline).getTime() - Date.now();
      if (diffMs <= 0) {
        setOverdue(true);
        const hrs = Math.abs(Math.round(diffMs / 3600000));
        setLabel(`SLA +${hrs}h overdue`);
      } else {
        setOverdue(false);
        const h = Math.floor(diffMs / 3600000);
        const m = Math.floor((diffMs % 3600000) / 60000);
        setLabel(`${h}h ${m}m SLA left`);
      }
    };

    update();
    const timer = setInterval(update, 30000);
    return () => clearInterval(timer);
  }, [slaDeadline, status]);

  if (!slaDeadline || status === "Resolved" || status === "Verified" || !label) {
    return null;
  }

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-mono font-semibold ${
        overdue
          ? "bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30"
          : "bg-slate-900/5 dark:bg-white/10 text-slate-700 dark:text-slate-200 border border-slate-500/20"
      }`}
    >
      <Clock className="w-3 h-3" />
      {label}
    </span>
  );
}
