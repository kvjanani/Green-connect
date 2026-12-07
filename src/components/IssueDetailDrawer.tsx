"use client";

import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Award,
  Bot,
  CheckCircle2,
  Edit3,
  Flame,
  Loader2,
  MapPin,
  MessageSquare,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
  Users,
  X,
} from "lucide-react";
import { NEIGHBORHOOD_PRESETS } from "@/lib/geo";
import {
  ISSUE_CATEGORIES,
  ISSUE_STATUSES,
  IssueDTO,
  MUNICIPAL_TEAMS,
  urgencyFromSeverity,
} from "@/lib/types";
import { BeforeAfterSlider } from "./BeforeAfterSlider";
import { SlaCountdown, StatusBadge, UrgencyBadge } from "./StatusAndUrgencyBadge";
import { useAppContext } from "./ThemeAndToastProvider";

interface IssueDetailDrawerProps {
  issueId: string | null;
  onClose: () => void;
  onUpdated: (issue: IssueDTO) => void;
  onDeleted: (id: string) => void;
}

export function IssueDetailDrawer({
  issueId,
  onClose,
  onUpdated,
  onDeleted,
}: IssueDetailDrawerProps) {
  const { showToast } = useAppContext();

  const [issue, setIssue] = useState<IssueDTO | null>(null);
  const [loading, setLoading] = useState(false);

  // Edit state
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editCategory, setEditCategory] = useState("");
  const [editSeverity, setEditSeverity] = useState(50);
  const [editAddress, setEditAddress] = useState("");
  const [editNeighborhood, setEditNeighborhood] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  // Delete confirmation modal
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Workflow & resolution proof state
  const [targetStatus, setTargetStatus] = useState("");
  const [assignedTeam, setAssignedTeam] = useState("");
  const [resolutionNote, setResolutionNote] = useState("");
  const [afterImageUrl, setAfterImageUrl] = useState("");
  const [uploadingAfter, setUploadingAfter] = useState(false);
  const [updatingWorkflow, setUpdatingWorkflow] = useState(false);

  // Corroborate & verify
  const [corroborating, setCorroborating] = useState(false);
  const [verifying, setVerifying] = useState(false);

  // Volunteer Eco-Squad pledge
  const [volunteerName, setVolunteerName] = useState("");
  const [squadName, setSquadName] = useState("Green Squad Alpha");
  const [volunteerRole, setVolunteerRole] = useState("Cleanup Volunteer");
  const [hoursPledged, setHoursPledged] = useState(2);
  const [joiningSquad, setJoiningSquad] = useState(false);

  // Comments
  const [commentAuthor, setCommentAuthor] = useState("Civic Member");
  const [commentContent, setCommentContent] = useState("");
  const [postingComment, setPostingComment] = useState(false);

  const loadIssue = useCallback(async (id: string) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/issues/${id}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load issue");
      const loaded: IssueDTO = data.issue;
      setIssue(loaded);
      setEditTitle(loaded.title);
      setEditDescription(loaded.description);
      setEditCategory(loaded.category);
      setEditSeverity(loaded.severityScore);
      setEditAddress(loaded.address);
      setEditNeighborhood(loaded.neighborhood);
      setTargetStatus(loaded.status);
      setAssignedTeam(loaded.assignedTeam || "");
      setAfterImageUrl(loaded.afterImageUrl || "");
    } catch (err) {
      showToast(
        "Failed to load issue",
        err instanceof Error ? err.message : "Error fetching details",
        "error"
      );
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    if (issueId) {
      setEditing(false);
      setConfirmDelete(false);
      setResolutionNote("");
      loadIssue(issueId);
    } else {
      setIssue(null);
    }
  }, [issueId, loadIssue]);

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!issue) return;
    setSavingEdit(true);
    try {
      const res = await fetch(`/api/issues/${issue.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: editTitle,
          description: editDescription,
          category: editCategory,
          severityScore: editSeverity,
          address: editAddress,
          neighborhood: editNeighborhood,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update");
      setIssue(data.issue);
      onUpdated(data.issue);
      setEditing(false);
      showToast("Report Updated", "Changes saved to SQLite database.", "success");
    } catch (err) {
      showToast("Update Failed", err instanceof Error ? err.message : "Error", "error");
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteIssue = async () => {
    if (!issue) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/issues/${issue.id}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Delete failed");
      }
      showToast("Report Deleted", `"${issue.title}" removed.`, "info");
      onDeleted(issue.id);
      setConfirmDelete(false);
      onClose();
    } catch (err) {
      showToast("Delete Failed", err instanceof Error ? err.message : "Error", "error");
    } finally {
      setDeleting(false);
    }
  };

  const handleUploadAfterPhoto = async (file: File | null) => {
    if (!file) return;
    setUploadingAfter(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Upload failed");
      setAfterImageUrl(data.url);
      showToast("After Photo Ready", "Click Update Workflow to run AI verification.", "info");
    } catch (err) {
      showToast("Upload Error", err instanceof Error ? err.message : "Error", "error");
    } finally {
      setUploadingAfter(false);
    }
  };

  const handleWorkflowUpdate = async () => {
    if (!issue) return;
    setUpdatingWorkflow(true);
    try {
      const resolvedUrl =
        (targetStatus === "Resolved" || targetStatus === "Verified") && !afterImageUrl
          ? issue.category === "Clogged Storm Drain"
            ? "/samples/clogged-drain-after.svg"
            : "/samples/illegal-dumping-after.svg"
          : afterImageUrl || undefined;

      const res = await fetch(`/api/issues/${issue.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: targetStatus,
          assignedTeam: assignedTeam || null,
          resolutionNote: resolutionNote || undefined,
          afterImageUrl: resolvedUrl,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Workflow update failed");
      setIssue(data.issue);
      onUpdated(data.issue);
      setResolutionNote("");
      if (data.issue.afterImageUrl) setAfterImageUrl(data.issue.afterImageUrl);
      showToast("Workflow Updated", `Status set to ${data.issue.status}`, "success");
    } catch (err) {
      showToast("Error", err instanceof Error ? err.message : "Update failed", "error");
    } finally {
      setUpdatingWorkflow(false);
    }
  };

  const handleCorroborate = async () => {
    if (!issue) return;
    setCorroborating(true);
    try {
      const res = await fetch(`/api/issues/${issue.id}/corroborate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ actorName: commentAuthor || "Nearby Resident" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed");
      setIssue(data.issue);
      onUpdated(data.issue);
      showToast(
        "Priority Boosted",
        `Corroborations: ${data.issue.corroborations} • Severity ${data.issue.severityScore}/100`,
        "success"
      );
    } catch (err) {
      showToast("Error", err instanceof Error ? err.message : "Failed", "error");
    } finally {
      setCorroborating(false);
    }
  };

  const handleVerifyVote = async () => {
    if (!issue) return;
    setVerifying(true);
    try {
      const res = await fetch(`/api/issues/${issue.id}/corroborate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "verify",
          actorName: commentAuthor || "Community Reviewer",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed");
      setIssue(data.issue);
      onUpdated(data.issue);
      showToast("Verification Recorded", `Votes: ${data.issue.verificationVotes}`, "success");
    } catch (err) {
      showToast("Error", err instanceof Error ? err.message : "Failed", "error");
    } finally {
      setVerifying(false);
    }
  };

  const handleJoinSquad = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!issue || !volunteerName.trim()) {
      showToast("Name Required", "Enter your name to join the Eco-Squad.", "error");
      return;
    }
    setJoiningSquad(true);
    try {
      const res = await fetch(`/api/issues/${issue.id}/pledges`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          volunteerName,
          squadName,
          role: volunteerRole,
          hoursPledged,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to join squad");
      await loadIssue(issue.id);
      setVolunteerName("");
      showToast(
        "Eco-Squad Joined!",
        `Earned +${data.pledge.pointsEarned} GreenPoints!`,
        "success"
      );
    } catch (err) {
      showToast("Error", err instanceof Error ? err.message : "Failed", "error");
    } finally {
      setJoiningSquad(false);
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!issue || !commentContent.trim()) return;
    setPostingComment(true);
    try {
      const res = await fetch(`/api/issues/${issue.id}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          authorName: commentAuthor,
          authorRole: "Citizen",
          content: commentContent,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to post comment");
      setCommentContent("");
      await loadIssue(issue.id);
      showToast("Comment Posted", "Added to report timeline.", "success");
    } catch (err) {
      showToast("Error", err instanceof Error ? err.message : "Failed", "error");
    } finally {
      setPostingComment(false);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    if (!issue) return;
    try {
      const res = await fetch(
        `/api/issues/${issue.id}/comments?commentId=${encodeURIComponent(commentId)}`,
        { method: "DELETE" }
      );
      if (!res.ok) throw new Error("Delete failed");
      await loadIssue(issue.id);
      showToast("Comment Removed", undefined, "info");
    } catch (err) {
      showToast("Error", err instanceof Error ? err.message : "Failed", "error");
    }
  };

  return (
    <AnimatePresence>
      {issueId && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-950/55 backdrop-blur-xs"
          />

          <motion.aside
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", stiffness: 320, damping: 32 }}
            className="relative z-10 w-full max-w-2xl h-full overflow-y-auto bg-white dark:bg-[#0b1813] border-l border-emerald-500/20 shadow-2xl flex flex-col"
          >
            {/* Top Bar */}
            <div className="sticky top-0 z-20 px-5 py-4 border-b border-slate-200/80 dark:border-white/10 bg-white/90 dark:bg-[#0b1813]/95 backdrop-blur-md flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 flex-wrap">
                {issue && <StatusBadge status={issue.status} />}
                {issue && <UrgencyBadge urgency={issue.urgencyTier} />}
                {issue && (
                  <SlaCountdown slaDeadline={issue.slaDeadline} status={issue.status} />
                )}
              </div>
              <div className="flex items-center gap-1.5">
                {issue && (
                  <>
                    <button
                      type="button"
                      onClick={() => setEditing((v) => !v)}
                      className="rounded-lg border border-slate-200 dark:border-white/10 p-2 text-slate-600 dark:text-slate-300 hover:border-emerald-500/40 hover:text-emerald-600 transition-colors cursor-pointer"
                      title="Edit Report"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      className="rounded-lg border border-rose-500/20 p-2 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                      title="Delete Report"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg p-2 text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                  aria-label="Close drawer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {loading || !issue ? (
              <div className="p-6 space-y-4">
                <div className="h-56 rounded-2xl bg-slate-200 dark:bg-white/5 animate-pulse" />
                <div className="h-6 w-2/3 rounded bg-slate-200 dark:bg-white/5 animate-pulse" />
                <div className="h-24 rounded-xl bg-slate-200 dark:bg-white/5 animate-pulse" />
              </div>
            ) : (
              <div className="p-5 sm:p-6 space-y-6">
                {/* Delete Confirmation Banner */}
                <AnimatePresence>
                  {confirmDelete && (
                    <motion.div
                      initial={{ opacity: 0, y: -8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      className="rounded-2xl border border-rose-500/40 bg-rose-50 dark:bg-rose-950/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div>
                        <p className="text-sm font-bold text-rose-900 dark:text-rose-200">
                          Permanently delete this report?
                        </p>
                        <p className="text-xs text-rose-700 dark:text-rose-300/80">
                          This removes the issue, timeline logs, pledges, and comments from SQLite.
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(false)}
                          className="rounded-lg border border-slate-300 dark:border-white/20 px-3 py-1.5 text-xs font-semibold cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={handleDeleteIssue}
                          disabled={deleting}
                          className="rounded-lg bg-rose-600 hover:bg-rose-500 text-white px-3 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-60"
                        >
                          {deleting ? "Deleting..." : "Confirm Delete"}
                        </button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Title & Edit Form */}
                {editing ? (
                  <form
                    onSubmit={handleSaveEdit}
                    className="rounded-2xl border border-emerald-500/30 bg-emerald-50/40 dark:bg-emerald-950/20 p-4 space-y-3"
                  >
                    <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                      Edit Report Details
                    </h3>
                    <input
                      type="text"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-semibold"
                    />
                    <textarea
                      rows={3}
                      value={editDescription}
                      onChange={(e) => setEditDescription(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <select
                        value={editCategory}
                        onChange={(e) => setEditCategory(e.target.value)}
                        className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                      >
                        {ISSUE_CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                      <select
                        value={editNeighborhood}
                        onChange={(e) => setEditNeighborhood(e.target.value)}
                        className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                      >
                        {NEIGHBORHOOD_PRESETS.map((n) => (
                          <option key={n.name} value={n.name}>
                            {n.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <input
                      type="text"
                      value={editAddress}
                      onChange={(e) => setEditAddress(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                    />
                    <div>
                      <div className="flex items-center justify-between text-xs font-semibold mb-1">
                        <span>Severity: {editSeverity}/100</span>
                        <UrgencyBadge urgency={urgencyFromSeverity(editSeverity)} />
                      </div>
                      <input
                        type="range"
                        min={1}
                        max={100}
                        value={editSeverity}
                        onChange={(e) => setEditSeverity(Number(e.target.value))}
                        className="w-full accent-emerald-600"
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditing(false)}
                        className="rounded-xl border border-slate-200 dark:border-white/10 px-3 py-1.5 text-xs font-semibold cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={savingEdit}
                        className="rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-60"
                      >
                        {savingEdit ? "Saving..." : "Save Changes"}
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                        {issue.category}
                      </span>
                      <span className="font-mono">
                        Severity {issue.severityScore}/100
                      </span>
                    </div>
                    <h2 className="text-xl font-extrabold text-slate-900 dark:text-white leading-tight">
                      {issue.title}
                    </h2>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-emerald-500" />
                        {issue.address} ({issue.neighborhood})
                      </span>
                      <span>• Reported by {issue.reporterName}</span>
                    </div>
                    <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed pt-1">
                      {issue.description}
                    </p>
                  </div>
                )}

                {/* Visual Evidence: Before/After Slider OR Single Image + Corroborate */}
                {issue.afterImageUrl ? (
                  <BeforeAfterSlider
                    beforeUrl={issue.beforeImageUrl}
                    afterUrl={issue.afterImageUrl}
                    resolutionConfidence={issue.resolutionConfidence}
                    resolutionSummary={issue.resolutionSummary}
                    verificationVotes={issue.verificationVotes}
                    status={issue.status}
                    onVerifyVote={handleVerifyVote}
                    verifying={verifying}
                  />
                ) : (
                  <div className="space-y-3">
                    <div className="relative aspect-[16/10] w-full rounded-2xl overflow-hidden border border-slate-200 dark:border-white/10 bg-slate-900">
                      <img
                        src={issue.beforeImageUrl}
                        alt={issue.title}
                        className="w-full h-full object-cover"
                      />
                      <span className="absolute top-3 left-3 rounded-full bg-slate-950/75 text-white px-2.5 py-0.5 text-[11px] font-semibold">
                        Site Evidence
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-500/25 bg-amber-50/60 dark:bg-amber-950/25 px-3.5 py-2.5">
                      <div className="text-xs">
                        <span className="font-bold text-slate-900 dark:text-white">
                          {issue.corroborations} Citizen Corroborations
                        </span>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Confirm this hazard is still active to raise dispatch priority.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleCorroborate}
                        disabled={corroborating}
                        className="shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white px-3 py-2 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60"
                      >
                        <Flame className="w-3.5 h-3.5" />
                        <span>
                          {corroborating ? "Boosting..." : "Still Here / Boost Priority"}
                        </span>
                      </button>
                    </div>
                  </div>
                )}

                {/* AI Triage Intelligence */}
                <div className="rounded-2xl border border-emerald-500/20 bg-emerald-50/50 dark:bg-emerald-950/25 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
                      <Bot className="w-4 h-4" />
                      AI Eco-Impact &amp; Safety Intelligence
                    </span>
                    <span className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400">
                      {issue.aiConfidence}% conf • ~{issue.co2RiskKg} kg CO2e
                    </span>
                  </div>
                  <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                    {issue.ecoImpactSummary}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="rounded-xl bg-white/80 dark:bg-white/5 p-3 border border-slate-200/60 dark:border-white/5">
                      <p className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5 mb-1.5">
                        <ShieldAlert className="w-3.5 h-3.5 text-amber-500" />
                        Safety Precautions
                      </p>
                      <ul className="list-disc pl-4 space-y-1 text-slate-600 dark:text-slate-300">
                        {issue.safetyPrecautions.map((p, i) => (
                          <li key={i}>{p}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="rounded-xl bg-white/80 dark:bg-white/5 p-3 border border-slate-200/60 dark:border-white/5">
                      <p className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5 mb-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-emerald-500" />
                        Recommended Action Plan
                      </p>
                      <ul className="list-disc pl-4 space-y-1 text-slate-600 dark:text-slate-300">
                        {issue.actionPlan.map((a, i) => (
                          <li key={i}>{a}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>

                {/* Smart Resolution Workflow & After-Photo Upload */}
                <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] p-4 space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    Smart Dispatch &amp; Resolution Workflow
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                        Lifecycle Status
                      </label>
                      <select
                        value={targetStatus}
                        onChange={(e) => setTargetStatus(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold"
                      >
                        {ISSUE_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                        Assigned Municipal / Community Team
                      </label>
                      <select
                        value={assignedTeam}
                        onChange={(e) => setAssignedTeam(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold"
                      >
                        <option value="">Unassigned</option>
                        {MUNICIPAL_TEAMS.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {(targetStatus === "Resolved" || targetStatus === "Verified") && (
                    <div className="rounded-xl border border-emerald-500/30 bg-emerald-50/60 dark:bg-emerald-950/30 p-3 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
                          Upload &ldquo;After&rdquo; Resolution Proof
                        </span>
                        <div className="flex items-center gap-2">
                          <label className="inline-flex items-center gap-1 rounded-lg bg-white dark:bg-slate-900 border border-emerald-500/30 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 cursor-pointer">
                            {uploadingAfter ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Upload className="w-3 h-3" />
                            )}
                            <span>Upload Photo</span>
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) =>
                                handleUploadAfterPhoto(e.target.files?.[0] ?? null)
                              }
                            />
                          </label>
                          <button
                            type="button"
                            onClick={() =>
                              setAfterImageUrl(
                                issue.category === "Clogged Storm Drain"
                                  ? "/samples/clogged-drain-after.svg"
                                  : "/samples/illegal-dumping-after.svg"
                              )
                            }
                            className="rounded-lg border border-slate-200 dark:border-white/15 px-2 py-1 text-[11px] font-medium hover:border-emerald-500 cursor-pointer"
                          >
                            Use Clean Sample
                          </button>
                        </div>
                      </div>
                      {afterImageUrl && (
                        <p className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400 truncate">
                          Proof staged: {afterImageUrl}
                        </p>
                      )}
                    </div>
                  )}

                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={resolutionNote}
                      onChange={(e) => setResolutionNote(e.target.value)}
                      placeholder="Add dispatch or resolution verification note..."
                      className="flex-1 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                    />
                    <button
                      type="button"
                      onClick={handleWorkflowUpdate}
                      disabled={updatingWorkflow}
                      className="rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60 inline-flex items-center gap-1.5"
                    >
                      {updatingWorkflow ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      )}
                      <span>Update Workflow</span>
                    </button>
                  </div>
                </div>

                {/* Community Eco-Squads & Adopt-a-Spot Micro-Bounties */}
                <div className="rounded-2xl border border-teal-500/25 bg-teal-50/50 dark:bg-teal-950/20 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-teal-800 dark:text-teal-300 flex items-center gap-1.5">
                      <Users className="w-4 h-4" />
                      Community Eco-Squad &amp; Adopt-a-Spot
                    </h3>
                    <span className="inline-flex items-center gap-1 rounded-full bg-teal-500/15 text-teal-700 dark:text-teal-300 px-2 py-0.5 text-[11px] font-bold">
                      <Award className="w-3 h-3" />
                      +200 GreenPoints Avg
                    </span>
                  </div>

                  {issue.pledges && issue.pledges.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {issue.pledges.map((p) => (
                        <div
                          key={p.id}
                          className="rounded-xl bg-white/90 dark:bg-slate-900/80 border border-teal-500/20 px-2.5 py-1.5 text-[11px]"
                        >
                          <span className="font-bold text-slate-900 dark:text-white">
                            {p.volunteerName}
                          </span>{" "}
                          <span className="text-slate-500">
                            ({p.role} • {p.hoursPledged}h • +{p.pointsEarned} pts)
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  <form
                    onSubmit={handleJoinSquad}
                    className="grid grid-cols-1 sm:grid-cols-4 gap-2"
                  >
                    <input
                      type="text"
                      value={volunteerName}
                      onChange={(e) => setVolunteerName(e.target.value)}
                      placeholder="Your name"
                      className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                    />
                    <select
                      value={volunteerRole}
                      onChange={(e) => setVolunteerRole(e.target.value)}
                      className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-2.5 py-2 text-xs"
                    >
                      <option>Cleanup Volunteer</option>
                      <option>Cleanup Lead</option>
                      <option>Sorting Specialist</option>
                      <option>Drain Clearing</option>
                    </select>
                    <select
                      value={hoursPledged}
                      onChange={(e) => setHoursPledged(Number(e.target.value))}
                      className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-2.5 py-2 text-xs"
                    >
                      <option value={1}>1.0 hr (+120 pts)</option>
                      <option value={2}>2.0 hrs (+200 pts)</option>
                      <option value={3}>3.0 hrs (+280 pts)</option>
                    </select>
                    <button
                      type="submit"
                      disabled={joiningSquad}
                      className="rounded-xl bg-teal-600 hover:bg-teal-500 text-white px-3 py-2 text-xs font-semibold cursor-pointer disabled:opacity-60"
                    >
                      {joiningSquad ? "Joining..." : "Join Cleanup Squad"}
                    </button>
                  </form>
                </div>

                {/* Timeline Audit Log */}
                <div className="space-y-2.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    Audit Timeline ({issue.updates?.length ?? 0})
                  </h3>
                  <div className="space-y-2 border-l-2 border-emerald-500/25 pl-4 ml-1.5">
                    {issue.updates?.map((upd) => (
                      <div key={upd.id} className="relative text-xs space-y-0.5">
                        <span className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-4 ring-white dark:ring-[#0b1813]" />
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900 dark:text-white">
                            {upd.status}
                          </span>
                          <span className="text-[11px] text-slate-400">
                            • {upd.actorName} ({upd.actorRole})
                          </span>
                        </div>
                        <p className="text-slate-600 dark:text-slate-300">{upd.note}</p>
                        <p className="text-[10px] font-mono text-slate-400">
                          {new Date(upd.createdAt).toLocaleString()}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Comments */}
                <div className="space-y-3 pt-2 border-t border-slate-200/80 dark:border-white/10">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                    <MessageSquare className="w-3.5 h-3.5" />
                    Community Field Notes ({issue.comments?.length ?? 0})
                  </h3>

                  <form onSubmit={handleAddComment} className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={commentAuthor}
                      onChange={(e) => setCommentAuthor(e.target.value)}
                      placeholder="Your name"
                      className="sm:w-36 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 px-3 py-2 text-xs"
                    />
                    <input
                      type="text"
                      value={commentContent}
                      onChange={(e) => setCommentContent(e.target.value)}
                      placeholder="Add an on-site update or observation..."
                      className="flex-1 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 px-3 py-2 text-xs"
                    />
                    <button
                      type="submit"
                      disabled={postingComment || !commentContent.trim()}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 dark:bg-emerald-600 text-white px-3.5 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Post</span>
                    </button>
                  </form>

                  <div className="space-y-2">
                    {issue.comments?.map((c) => (
                      <div
                        key={c.id}
                        className="rounded-xl border border-slate-200/70 dark:border-white/10 bg-slate-50/80 dark:bg-white/[0.03] p-3 flex items-start justify-between gap-2"
                      >
                        <div className="space-y-0.5 text-xs">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-slate-900 dark:text-white">
                              {c.authorName}
                            </span>
                            <span className="rounded bg-slate-200/80 dark:bg-white/10 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:text-slate-300">
                              {c.authorRole}
                            </span>
                            <span className="text-[10px] text-slate-400">
                              {new Date(c.createdAt).toLocaleString()}
                            </span>
                          </div>
                          <p className="text-slate-700 dark:text-slate-300">{c.content}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteComment(c.id)}
                          className="text-slate-400 hover:text-rose-500 p-1 cursor-pointer"
                          aria-label="Delete comment"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
