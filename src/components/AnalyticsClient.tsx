"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  Award,
  BarChart3,
  Clock,
  Leaf,
  ShieldCheck,
  Sparkles,
  Trophy,
  Wind,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AnimatedCounter } from "./AnimatedCounter";

interface AnalyticsPayload {
  ecoHealthScore: number;
  totalIssues: number;
  resolvedCount: number;
  co2MitigatedKg: number;
  co2AtRiskKg: number;
  categoryBreakdown: Array<{
    category: string;
    total: number;
    resolved: number;
    avgSeverity: number;
    co2Kg: number;
  }>;
  statusDistribution: Array<{ status: string; count: number }>;
  urgencyBreakdown: Array<{ tier: string; count: number }>;
  neighborhoodScores: Array<{
    neighborhood: string;
    score: number;
    activeCount: number;
    totalCount: number;
  }>;
  leaderboard: Array<{
    volunteerName: string;
    squadName: string;
    totalPoints: number;
    totalHours: number;
    missionsCount: number;
    topRole: string;
  }>;
  activeCriticalSla: Array<{
    id: string;
    title: string;
    neighborhood: string;
    status: string;
    slaDeadline: string;
    hoursRemaining: number;
  }>;
}

const PIE_COLORS = ["#10b981", "#0ea5e9", "#f59e0b", "#ef4444", "#8b5cf6", "#14b8a6"];

export function AnalyticsClient() {
  const [data, setData] = useState<AnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/analytics")
      .then((res) => res.json())
      .then((json) => setData(json))
      .catch((err) => console.error("Analytics error:", err))
      .finally(() => setLoading(false));
  }, []);

  if (loading || !data) {
    return (
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 space-y-4">
        <div className="h-36 rounded-3xl bg-slate-200 dark:bg-white/5 animate-pulse" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="h-80 rounded-2xl bg-slate-200 dark:bg-white/5 animate-pulse" />
          <div className="h-80 rounded-2xl bg-slate-200 dark:bg-white/5 animate-pulse" />
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Header Banner */}
      <section className="rounded-3xl border border-emerald-500/20 bg-gradient-to-br from-emerald-950 via-[#0d261d] to-teal-950 text-white p-6 sm:p-8 shadow-xl">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-emerald-400/15 border border-emerald-400/30 px-3 py-1 text-xs font-semibold text-emerald-200 mb-2">
              <BarChart3 className="w-3.5 h-3.5" />
              <span>Civic SLA &amp; Neighborhood Eco-Health Telemetry</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Environmental Impact &amp; Eco-Squad Champions
            </h1>
          </div>
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 px-4 py-2 text-xs font-semibold transition-colors self-start"
          >
            Back to Command Hub →
          </Link>
        </div>

        <div className="mt-6 grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="rounded-2xl bg-white/10 p-4 border border-white/10">
            <p className="text-xs text-emerald-200 font-semibold flex items-center justify-between">
              <span>Neighborhood Eco-Health</span>
              <ShieldCheck className="w-4 h-4" />
            </p>
            <p className="mt-1.5 text-3xl font-extrabold text-emerald-300">
              <AnimatedCounter value={data.ecoHealthScore} suffix="/100" />
            </p>
          </div>
          <div className="rounded-2xl bg-white/10 p-4 border border-white/10">
            <p className="text-xs text-sky-200 font-semibold flex items-center justify-between">
              <span>Issues Resolved / Verified</span>
              <Sparkles className="w-4 h-4" />
            </p>
            <p className="mt-1.5 text-3xl font-extrabold">
              <AnimatedCounter value={data.resolvedCount} />{" "}
              <span className="text-sm font-medium text-white/70">
                / {data.totalIssues}
              </span>
            </p>
          </div>
          <div className="rounded-2xl bg-white/10 p-4 border border-white/10">
            <p className="text-xs text-emerald-200 font-semibold flex items-center justify-between">
              <span>CO2e Mitigated</span>
              <Leaf className="w-4 h-4" />
            </p>
            <p className="mt-1.5 text-3xl font-extrabold text-emerald-300">
              <AnimatedCounter value={Math.round(data.co2MitigatedKg)} suffix=" kg" />
            </p>
          </div>
          <div className="rounded-2xl bg-white/10 p-4 border border-white/10">
            <p className="text-xs text-amber-200 font-semibold flex items-center justify-between">
              <span>Active CO2e Exposure</span>
              <Wind className="w-4 h-4" />
            </p>
            <p className="mt-1.5 text-3xl font-extrabold text-amber-300">
              <AnimatedCounter value={Math.round(data.co2AtRiskKg)} suffix=" kg" />
            </p>
          </div>
        </div>
      </section>

      {/* Active Critical SLA Watchlist */}
      {data.activeCriticalSla.length > 0 && (
        <section className="rounded-2xl border border-rose-500/25 bg-rose-50/70 dark:bg-rose-950/20 p-5 space-y-3">
          <h2 className="text-sm font-bold text-rose-900 dark:text-rose-200 flex items-center gap-2">
            <Clock className="w-4 h-4 text-rose-600" />
            Live Critical Civic SLA Watchlist (12-Hour Response Target)
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {data.activeCriticalSla.map((sla) => (
              <Link
                key={sla.id}
                href={`/?issue=${sla.id}`}
                className="rounded-xl bg-white/90 dark:bg-slate-900/85 border border-rose-500/20 p-3.5 hover:border-rose-500/50 transition-all space-y-1"
              >
                <div className="flex items-center justify-between text-[11px] font-mono">
                  <span className="font-bold text-rose-600 dark:text-rose-400">
                    {sla.hoursRemaining > 0
                      ? `${sla.hoursRemaining}h remaining`
                      : `${Math.abs(sla.hoursRemaining)}h overdue`}
                  </span>
                  <span className="text-slate-500">{sla.status}</span>
                </div>
                <p className="text-xs font-bold text-slate-900 dark:text-white line-clamp-1">
                  {sla.title}
                </p>
                <p className="text-[11px] text-slate-500">{sla.neighborhood}</p>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Charts Row */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/90 dark:bg-[#0d1c16]/90 p-5 shadow-sm">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white mb-4">
            Reports &amp; Remediation by Environmental Category
          </h2>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.categoryBreakdown} margin={{ left: -12, right: 10 }}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis
                  dataKey="category"
                  tick={{ fontSize: 10 }}
                  interval={0}
                  angle={-15}
                  textAnchor="end"
                  height={56}
                />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="total" name="Total Reports" fill="#0ea5e9" radius={[6, 6, 0, 0]} />
                <Bar dataKey="resolved" name="Resolved" fill="#10b981" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/90 dark:bg-[#0d1c16]/90 p-5 shadow-sm">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white mb-4">
            Workflow Lifecycle Distribution
          </h2>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data.statusDistribution}
                  dataKey="count"
                  nameKey="status"
                  cx="50%"
                  cy="50%"
                  innerRadius={56}
                  outerRadius={92}
                  paddingAngle={4}
                >
                  {data.statusDistribution.map((entry, idx) => (
                    <Cell key={entry.status} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Neighborhood Eco-Health + Community Champions Leaderboard */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/90 dark:bg-[#0d1c16]/90 p-5 shadow-sm space-y-4">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-500" />
            Neighborhood Eco-Health Index
          </h2>
          <div className="space-y-3">
            {data.neighborhoodScores.map((n) => (
              <div key={n.neighborhood} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {n.neighborhood}
                  </span>
                  <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                    {n.score}/100 ({n.activeCount} active)
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${n.score}%` }}
                    transition={{ duration: 0.7 }}
                    className={`h-full rounded-full ${
                      n.score >= 80
                        ? "bg-emerald-500"
                        : n.score >= 65
                          ? "bg-amber-500"
                          : "bg-rose-500"
                    }`}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-7 rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/90 dark:bg-[#0d1c16]/90 p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Trophy className="w-4 h-4 text-amber-500" />
              Community Champions Leaderboard (GreenPoints)
            </h2>
            <span className="text-xs text-slate-500">Adopt-a-Spot Rewards</span>
          </div>

          {data.leaderboard.length === 0 ? (
            <p className="text-xs text-slate-500">
              No volunteer pledges recorded yet. Join a Cleanup Squad on any issue!
            </p>
          ) : (
            <div className="space-y-2.5">
              {data.leaderboard.map((champ, idx) => (
                <div
                  key={champ.volunteerName}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/70 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] px-3.5 py-2.5"
                >
                  <div className="flex items-center gap-3">
                    <span
                      className={`h-7 w-7 rounded-full flex items-center justify-center text-xs font-extrabold ${
                        idx === 0
                          ? "bg-amber-400 text-slate-950"
                          : idx === 1
                            ? "bg-slate-300 text-slate-900"
                            : idx === 2
                              ? "bg-orange-300 text-slate-950"
                              : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                      }`}
                    >
                      #{idx + 1}
                    </span>
                    <div>
                      <p className="text-xs font-bold text-slate-900 dark:text-white">
                        {champ.volunteerName}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {champ.squadName} • {champ.topRole} • {champ.totalHours}h across{" "}
                        {champ.missionsCount} mission(s)
                      </p>
                    </div>
                  </div>
                  <div className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 px-3 py-1 text-xs font-extrabold font-mono">
                    <Award className="w-3.5 h-3.5" />
                    {champ.totalPoints} pts
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
