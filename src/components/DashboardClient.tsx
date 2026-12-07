"use client";

import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  Activity,
  AlertOctagon,
  Award,
  CheckCircle2,
  Clock,
  Flame,
  Kanban,
  LayoutGrid,
  Map as MapIcon,
  MapPin,
  PlusCircle,
  Search,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import {
  ISSUE_CATEGORIES,
  ISSUE_STATUSES,
  IssueDTO,
  URGENCY_TIERS,
} from "@/lib/types";
import { AnimatedCounter } from "./AnimatedCounter";
import { HotspotMap } from "./HotspotMap";
import { IssueDetailDrawer } from "./IssueDetailDrawer";
import { KanbanBoard } from "./KanbanBoard";
import { ReportIssueModal } from "./ReportIssueModal";
import { SlaCountdown, StatusBadge, UrgencyBadge } from "./StatusAndUrgencyBadge";
import { useAppContext } from "./ThemeAndToastProvider";

interface DashboardMetrics {
  totalReports: number;
  activeHotspots: number;
  criticalCount: number;
  avgResolutionHours: number;
  ecoHealthScore: number;
  totalGreenPoints: number;
  totalVolunteers: number;
}

type ViewMode = "map" | "kanban" | "grid";

export function DashboardClient() {
  const { showToast } = useAppContext();

  const [issues, setIssues] = useState<IssueDTO[]>([]);
  const [metrics, setMetrics] = useState<DashboardMetrics>({
    totalReports: 0,
    activeHotspots: 0,
    criticalCount: 0,
    avgResolutionHours: 0,
    ecoHealthScore: 84,
    totalGreenPoints: 0,
    totalVolunteers: 0,
  });
  const [loading, setLoading] = useState(true);

  const [viewMode, setViewMode] = useState<ViewMode>("map");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [urgency, setUrgency] = useState("All");
  const [status, setStatus] = useState("All");
  const [sort, setSort] = useState("priority");

  const [reportOpen, setReportOpen] = useState(false);
  const [selectedIssueId, setSelectedIssueId] = useState<string | null>(null);

  const fetchIssues = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set("search", search.trim());
      if (category !== "All") params.set("category", category);
      if (urgency !== "All") params.set("urgency", urgency);
      if (status !== "All") params.set("status", status);
      params.set("sort", sort);

      const res = await fetch(`/api/issues?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load issues");

      setIssues(data.issues ?? []);
      if (data.metrics) setMetrics(data.metrics);
    } catch (err) {
      showToast(
        "Fetch Error",
        err instanceof Error ? err.message : "Unable to load issues",
        "error"
      );
    } finally {
      setLoading(false);
    }
  }, [search, category, urgency, status, sort, showToast]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchIssues();
    }, 150);
    return () => clearTimeout(timer);
  }, [fetchIssues]);

  useEffect(() => {
    const openHandler = () => setReportOpen(true);
    window.addEventListener("gc:open-report-modal", openHandler);

    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get("report") === "1") {
      setReportOpen(true);
    }
    const inspectId = urlParams.get("issue");
    if (inspectId) {
      setSelectedIssueId(inspectId);
    }

    return () => window.removeEventListener("gc:open-report-modal", openHandler);
  }, []);

  const handleQuickAdvance = async (issue: IssueDTO, nextStatus: string) => {
    try {
      const afterImageUrl =
        (nextStatus === "Resolved" || nextStatus === "Verified") && !issue.afterImageUrl
          ? issue.category === "Clogged Storm Drain"
            ? "/samples/clogged-drain-after.svg"
            : "/samples/illegal-dumping-after.svg"
          : undefined;

      const res = await fetch(`/api/issues/${issue.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: nextStatus,
          afterImageUrl,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Update failed");
      showToast("Status Updated", `${issue.title} → ${nextStatus}`, "success");
      fetchIssues();
    } catch (err) {
      showToast("Error", err instanceof Error ? err.message : "Failed", "error");
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Hero / Overview Strip */}
      <section className="relative overflow-hidden rounded-3xl border border-emerald-500/20 bg-gradient-to-br from-emerald-950 via-[#0d261d] to-teal-950 text-white p-6 sm:p-8 shadow-xl">
        <div className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-emerald-500/20 blur-3xl pointer-events-none" />
        <div className="absolute -left-20 -bottom-24 h-64 w-64 rounded-full bg-teal-400/15 blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2.5 max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full bg-emerald-400/15 border border-emerald-400/30 px-3 py-1 text-xs font-semibold text-emerald-200">
              <Sparkles className="w-3.5 h-3.5" />
              <span>AI-Powered Civic Environmental Detection &amp; Smart Resolution</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Neighborhood Environmental Command Hub
            </h1>
            <p className="text-sm text-emerald-100/80 leading-relaxed">
              Report hazards with AI Vision triage, detect duplicate hotspot clusters within 250m, track live SLA response, and verify cleanups with interactive Before/After proof.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setReportOpen(true)}
              className="inline-flex items-center gap-2 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 px-5 py-3 text-sm font-extrabold shadow-lg shadow-emerald-500/25 transition-all cursor-pointer"
            >
              <PlusCircle className="w-4 h-4" />
              <span>Report Environmental Issue</span>
            </button>
          </div>
        </div>

        {/* Animated KPI Strip */}
        <div className="relative z-10 mt-6 grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="rounded-2xl bg-white/10 backdrop-blur-md border border-white/10 p-4">
            <div className="flex items-center justify-between text-emerald-200 text-xs font-semibold">
              <span>Total Reports</span>
              <Activity className="w-4 h-4" />
            </div>
            <p className="mt-1.5 text-2xl sm:text-3xl font-extrabold">
              <AnimatedCounter value={metrics.totalReports} />
            </p>
            <p className="text-[11px] text-emerald-100/70 mt-0.5">
              Persisted in civic ledger
            </p>
          </div>

          <div className="rounded-2xl bg-white/10 backdrop-blur-md border border-white/10 p-4">
            <div className="flex items-center justify-between text-amber-200 text-xs font-semibold">
              <span>Active Hotspots</span>
              <AlertOctagon className="w-4 h-4" />
            </div>
            <p className="mt-1.5 text-2xl sm:text-3xl font-extrabold">
              <AnimatedCounter value={metrics.activeHotspots} />
            </p>
            <p className="text-[11px] text-rose-200 mt-0.5 font-medium">
              {metrics.criticalCount} Critical SLA active
            </p>
          </div>

          <div className="rounded-2xl bg-white/10 backdrop-blur-md border border-white/10 p-4">
            <div className="flex items-center justify-between text-sky-200 text-xs font-semibold">
              <span>Avg Resolution Time</span>
              <Clock className="w-4 h-4" />
            </div>
            <p className="mt-1.5 text-2xl sm:text-3xl font-extrabold">
              <AnimatedCounter value={metrics.avgResolutionHours} suffix="h" />
            </p>
            <p className="text-[11px] text-emerald-100/70 mt-0.5">
              {metrics.totalVolunteers} Eco-Squad pledges ({metrics.totalGreenPoints} pts)
            </p>
          </div>

          <div className="rounded-2xl bg-white/10 backdrop-blur-md border border-emerald-400/25 p-4">
            <div className="flex items-center justify-between text-emerald-200 text-xs font-semibold">
              <span>Eco-Health Score</span>
              <ShieldCheck className="w-4 h-4" />
            </div>
            <p className="mt-1.5 text-2xl sm:text-3xl font-extrabold text-emerald-300">
              <AnimatedCounter value={metrics.ecoHealthScore} suffix="/100" />
            </p>
            <div className="mt-1.5 h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${metrics.ecoHealthScore}%` }}
                transition={{ duration: 0.9, ease: "easeOut" }}
                className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-teal-300"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Filter & View Switcher Bar */}
      <section className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/85 dark:bg-[#0d1c16]/85 backdrop-blur-md p-4 shadow-sm space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Search + Filters */}
          <div className="flex flex-wrap items-center gap-2.5 flex-1">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search title, address, neighborhood..."
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 pl-9 pr-3 py-2 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
              />
            </div>

            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              aria-label="Filter by category"
              className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs font-semibold"
            >
              <option value="All">All Categories</option>
              {ISSUE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <select
              value={urgency}
              onChange={(e) => setUrgency(e.target.value)}
              aria-label="Filter by urgency"
              className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs font-semibold"
            >
              <option value="All">All Urgency</option>
              {URGENCY_TIERS.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>

            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              aria-label="Filter by status"
              className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs font-semibold"
            >
              <option value="All">All Statuses</option>
              {ISSUE_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            <select
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              aria-label="Sort issues"
              className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs font-semibold"
            >
              <option value="priority">Sort: Highest Priority</option>
              <option value="newest">Sort: Newest First</option>
              <option value="corroborations">Sort: Most Corroborated</option>
            </select>
          </div>

          {/* 3 Switchable Views */}
          <div className="inline-flex items-center rounded-xl bg-slate-100 dark:bg-white/5 p-1 border border-slate-200/80 dark:border-white/10 self-start lg:self-auto">
            <button
              type="button"
              onClick={() => setViewMode("map")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                viewMode === "map"
                  ? "bg-white dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 shadow-sm"
                  : "text-slate-600 dark:text-slate-300"
              }`}
            >
              <MapIcon className="w-3.5 h-3.5" />
              <span>Hotspot Map</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("kanban")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                viewMode === "kanban"
                  ? "bg-white dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 shadow-sm"
                  : "text-slate-600 dark:text-slate-300"
              }`}
            >
              <Kanban className="w-3.5 h-3.5" />
              <span>Kanban</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                viewMode === "grid"
                  ? "bg-white dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 shadow-sm"
                  : "text-slate-600 dark:text-slate-300"
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Grid View</span>
            </button>
          </div>
        </div>
      </section>

      {/* Main Workspace View */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div
              key={n}
              className="h-64 rounded-2xl border border-slate-200/70 dark:border-white/10 bg-white/60 dark:bg-white/5 animate-pulse"
            />
          ))}
        </div>
      ) : viewMode === "map" ? (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 space-y-2.5">
            <HotspotMap
              issues={issues}
              selectedIssueId={selectedIssueId}
              onSelectIssue={(iss) => setSelectedIssueId(iss.id)}
              heightClass="h-[540px]"
            />
            <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-500 dark:text-slate-400 px-1">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-rose-500 ring-4 ring-rose-500/25" />
                Critical (Pulsing Radar)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-orange-500" />
                High
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-yellow-500" />
                Moderate
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                Low / Resolved
              </span>
            </div>
          </div>

          <div className="lg:col-span-5 space-y-3 max-h-[580px] overflow-y-auto pr-1">
            {issues.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 dark:border-white/15 p-8 text-center text-sm text-slate-500">
                No environmental issues match the current filters.
              </div>
            ) : (
              issues.map((issue, idx) => (
                <motion.article
                  key={issue.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: idx * 0.04 }}
                  onClick={() => setSelectedIssueId(issue.id)}
                  className="group rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/90 dark:bg-[#0d1c16]/90 p-3.5 shadow-sm hover:shadow-md hover:border-emerald-500/40 transition-all cursor-pointer flex gap-3.5"
                >
                  <div className="w-24 h-24 rounded-xl overflow-hidden shrink-0 bg-slate-900 border border-slate-200/60 dark:border-white/10 relative">
                    <img
                      src={issue.beforeImageUrl}
                      alt={issue.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    {issue.afterImageUrl && (
                      <span className="absolute bottom-1 right-1 rounded bg-emerald-600 text-white px-1.5 py-0.5 text-[9px] font-bold">
                        BEFORE/AFTER
                      </span>
                    )}
                  </div>

                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <StatusBadge status={issue.status} />
                      <UrgencyBadge urgency={issue.urgencyTier} />
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate group-hover:text-emerald-600 dark:group-hover:text-emerald-400">
                      {issue.title}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1 truncate">
                      <MapPin className="w-3 h-3 shrink-0 text-emerald-500" />
                      {issue.address}
                    </p>
                    <div className="flex items-center justify-between pt-1 text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1 font-medium">
                        <Flame className="w-3.5 h-3.5 text-amber-500" />
                        {issue.corroborations} • Sev {issue.severityScore}
                      </span>
                      <SlaCountdown slaDeadline={issue.slaDeadline} status={issue.status} />
                    </div>
                  </div>
                </motion.article>
              ))
            )}
          </div>
        </section>
      ) : viewMode === "kanban" ? (
        <KanbanBoard
          issues={issues}
          onSelectIssue={(iss) => setSelectedIssueId(iss.id)}
          onQuickAdvance={handleQuickAdvance}
        />
      ) : (
        <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {issues.map((issue, idx) => {
            const isAdoptable =
              (issue.urgencyTier === "Low" || issue.urgencyTier === "Moderate") &&
              issue.status !== "Resolved" &&
              issue.status !== "Verified";
            return (
              <motion.article
                key={issue.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.04 }}
                onClick={() => setSelectedIssueId(issue.id)}
                className="group rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/90 dark:bg-[#0d1c16]/90 overflow-hidden shadow-sm hover:shadow-xl hover:border-emerald-500/40 transition-all cursor-pointer flex flex-col"
              >
                <div className="relative aspect-[16/10] w-full bg-slate-900 overflow-hidden">
                  <img
                    src={issue.beforeImageUrl}
                    alt={issue.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                  <div className="absolute top-3 left-3 flex items-center gap-1.5">
                    <StatusBadge status={issue.status} />
                  </div>
                  <div className="absolute top-3 right-3">
                    <UrgencyBadge urgency={issue.urgencyTier} />
                  </div>
                  {issue.afterImageUrl && (
                    <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 rounded-full bg-emerald-600/95 text-white px-2.5 py-0.5 text-[10px] font-bold shadow">
                      <CheckCircle2 className="w-3 h-3" />
                      Before/After Proof
                    </span>
                  )}
                  {isAdoptable && (
                    <span className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1 rounded-full bg-teal-600/95 text-white px-2.5 py-0.5 text-[10px] font-bold shadow">
                      <Award className="w-3 h-3" />
                      Adopt-a-Spot Eligible
                    </span>
                  )}
                </div>

                <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold">
                      <span>{issue.category}</span>
                      <span className="font-mono">Severity {issue.severityScore}/100</span>
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white line-clamp-2 group-hover:text-emerald-600 dark:group-hover:text-emerald-400">
                      {issue.title}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                      {issue.description}
                    </p>
                  </div>

                  <div className="pt-2.5 border-t border-slate-100 dark:border-white/5 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1 truncate max-w-[160px]">
                      <MapPin className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      {issue.neighborhood}
                    </span>
                    <div className="flex items-center gap-2.5">
                      <span className="inline-flex items-center gap-1">
                        <Flame className="w-3.5 h-3.5 text-amber-500" />
                        {issue.corroborations}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Users className="w-3.5 h-3.5 text-teal-500" />
                        {issue._count?.pledges ?? 0}
                      </span>
                    </div>
                  </div>
                </div>
              </motion.article>
            );
          })}
        </section>
      )}

      {/* Report Issue Modal */}
      <ReportIssueModal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        existingIssues={issues}
        onCreated={() => fetchIssues()}
        onCorroborated={() => fetchIssues()}
      />

      {/* Issue Detail Drawer */}
      <IssueDetailDrawer
        issueId={selectedIssueId}
        onClose={() => setSelectedIssueId(null)}
        onUpdated={() => fetchIssues()}
        onDeleted={() => fetchIssues()}
      />
    </div>
  );
}
