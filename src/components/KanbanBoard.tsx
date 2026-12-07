"use client";

import { motion } from "framer-motion";
import { ArrowRight, Flame, MapPin, Users } from "lucide-react";
import { ISSUE_STATUSES, IssueDTO } from "@/lib/types";
import { SlaCountdown, UrgencyBadge } from "./StatusAndUrgencyBadge";

interface KanbanBoardProps {
  issues: IssueDTO[];
  onSelectIssue: (issue: IssueDTO) => void;
  onQuickAdvance: (issue: IssueDTO, nextStatus: string) => Promise<void>;
}

export function KanbanBoard({
  issues,
  onSelectIssue,
  onQuickAdvance,
}: KanbanBoardProps) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-6 gap-3.5">
      {ISSUE_STATUSES.map((status, colIdx) => {
        const colIssues = issues.filter((i) => i.status === status);
        const nextStatus =
          colIdx < ISSUE_STATUSES.length - 1 ? ISSUE_STATUSES[colIdx + 1] : null;

        return (
          <div
            key={status}
            className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/70 dark:bg-white/[0.03] backdrop-blur-sm p-3 flex flex-col min-h-[340px]"
          >
            <div className="flex items-center justify-between pb-2.5 mb-2.5 border-b border-slate-200/70 dark:border-white/10">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                {status}
              </span>
              <span className="rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 px-2 py-0.5 text-[11px] font-bold tabular-nums">
                {colIssues.length}
              </span>
            </div>

            <div className="space-y-2.5 flex-1">
              {colIssues.length === 0 ? (
                <div className="h-24 rounded-xl border border-dashed border-slate-200 dark:border-white/10 flex items-center justify-center text-[11px] text-slate-400">
                  No reports
                </div>
              ) : (
                colIssues.map((issue, idx) => (
                  <motion.div
                    key={issue.id}
                    layout
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: idx * 0.04 }}
                    onClick={() => onSelectIssue(issue)}
                    className="group rounded-xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#0d1c16] p-2.5 shadow-sm hover:shadow-md hover:border-emerald-500/40 transition-all cursor-pointer space-y-2"
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <UrgencyBadge urgency={issue.urgencyTier} />
                      <span className="text-[11px] font-mono font-bold text-slate-500 dark:text-slate-400">
                        {issue.severityScore}/100
                      </span>
                    </div>

                    <p className="text-xs font-bold text-slate-900 dark:text-white line-clamp-2 leading-snug group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors">
                      {issue.title}
                    </p>

                    <div className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                      <MapPin className="w-3 h-3 shrink-0" />
                      <span className="truncate">{issue.neighborhood}</span>
                    </div>

                    <SlaCountdown slaDeadline={issue.slaDeadline} status={issue.status} />

                    <div className="pt-1.5 border-t border-slate-100 dark:border-white/5 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        <Flame className="w-3 h-3 text-amber-500" />
                        {issue.corroborations}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Users className="w-3 h-3 text-emerald-500" />
                        {issue._count?.pledges ?? issue.pledges?.length ?? 0}
                      </span>

                      {nextStatus && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onQuickAdvance(issue, nextStatus);
                          }}
                          title={`Move to ${nextStatus}`}
                          className="inline-flex items-center gap-0.5 rounded-md bg-emerald-500/10 hover:bg-emerald-600 text-emerald-700 hover:text-white dark:text-emerald-300 px-1.5 py-0.5 font-semibold transition-colors cursor-pointer"
                        >
                          <span>Next</span>
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </motion.div>
                ))
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
