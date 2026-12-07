"use client";

import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Flame,
  Loader2,
  MapPin,
  Radar,
  ShieldAlert,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import { NEIGHBORHOOD_PRESETS } from "@/lib/geo";
import {
  AITriageResult,
  ISSUE_CATEGORIES,
  IssueDTO,
  NearbyDuplicateMatch,
  urgencyFromSeverity,
} from "@/lib/types";
import { HotspotMap } from "./HotspotMap";
import { UrgencyBadge } from "./StatusAndUrgencyBadge";
import { useAppContext } from "./ThemeAndToastProvider";

interface ReportIssueModalProps {
  open: boolean;
  onClose: () => void;
  existingIssues: IssueDTO[];
  onCreated: (issue: IssueDTO) => void;
  onCorroborated: (issue: IssueDTO) => void;
}

const SAMPLE_PRESETS = [
  {
    label: "Water Spill",
    url: "/samples/water-contamination.svg",
    hint: "Water Contamination",
    desc: "Oily chemical sheen and white foam discharging near river channel reeds.",
  },
  {
    label: "Illegal Dump",
    url: "/samples/illegal-dumping-before.svg",
    hint: "Illegal Dumping",
    desc: "Large pile of discarded contractor debris and trash bags blocking pedestrian path.",
  },
  {
    label: "Clogged Drain",
    url: "/samples/clogged-drain-before.svg",
    hint: "Clogged Storm Drain",
    desc: "Storm grate packed with plastic bottles and leaves causing roadway pooling.",
  },
  {
    label: "Park Litter",
    url: "/samples/park-litter.svg",
    hint: "Park Litter",
    desc: "Weekend picnic litter and single-use plastics scattered across meadow grass.",
  },
];

const SCAN_STEPS = [
  "Detecting hazard...",
  "Estimating severity & CO2e risk...",
  "Checking nearby clusters (~250m)...",
];

export function ReportIssueModal({
  open,
  onClose,
  existingIssues,
  onCreated,
  onCorroborated,
}: ReportIssueModalProps) {
  const { showToast } = useAppContext();

  const [reporterName, setReporterName] = useState("Alex Rivera");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<string>("Illegal Dumping");
  const [severityScore, setSeverityScore] = useState<number>(65);
  const [neighborhood, setNeighborhood] = useState(NEIGHBORHOOD_PRESETS[0].name);
  const [address, setAddress] = useState(NEIGHBORHOOD_PRESETS[0].address);
  const [coords, setCoords] = useState({
    lat: NEIGHBORHOOD_PRESETS[0].latitude,
    lng: NEIGHBORHOOD_PRESETS[0].longitude,
  });
  const [imageUrl, setImageUrl] = useState<string>("/samples/illegal-dumping-before.svg");
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);

  const [scanning, setScanning] = useState(false);
  const [scanStepIndex, setScanStepIndex] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [boostingId, setBoostingId] = useState<string | null>(null);

  const [analysis, setAnalysis] = useState<AITriageResult | null>(null);
  const [nearbyMatches, setNearbyMatches] = useState<NearbyDuplicateMatch[]>([]);

  // Rotate scan step text while scanning
  useEffect(() => {
    if (!scanning) return;
    setScanStepIndex(0);
    const t1 = setTimeout(() => setScanStepIndex(1), 500);
    const t2 = setTimeout(() => setScanStepIndex(2), 1000);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [scanning]);

  const runAiScan = useCallback(
    async (opts?: {
      file?: File | null;
      customUrl?: string;
      customDesc?: string;
      hintCat?: string;
      lat?: number;
      lng?: number;
    }) => {
      setScanning(true);
      try {
        const targetLat = opts?.lat ?? coords.lat;
        const targetLng = opts?.lng ?? coords.lng;
        const targetDesc = opts?.customDesc ?? description;
        const targetFile = opts?.file !== undefined ? opts.file : uploadedFile;
        const targetUrl = opts?.customUrl ?? imageUrl;

        let res: Response;
        if (targetFile) {
          const fd = new FormData();
          fd.append("file", targetFile);
          fd.append("description", targetDesc);
          fd.append("hintCategory", opts?.hintCat ?? category);
          fd.append("latitude", String(targetLat));
          fd.append("longitude", String(targetLng));
          res = await fetch("/api/ai/analyze", { method: "POST", body: fd });
        } else {
          res = await fetch("/api/ai/analyze", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              imageUrl: targetUrl,
              filename: targetUrl,
              description: targetDesc,
              hintCategory: opts?.hintCat ?? category,
              latitude: targetLat,
              longitude: targetLng,
            }),
          });
        }

        // Let the scanner beam finish one clean sweep for visual feedback
        await new Promise((r) => setTimeout(r, 1200));

        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "AI scan failed");

        const result: AITriageResult = data.analysis;
        setAnalysis(result);
        setNearbyMatches(data.nearbyMatches ?? []);
        setCategory(result.category);
        setSeverityScore(result.severityScore);
        if (!title.trim() || opts?.customDesc) {
          setTitle(result.suggestedTitle);
        }
      } catch (err) {
        showToast(
          "AI Triage Fallback",
          err instanceof Error ? err.message : "Could not analyze image",
          "error"
        );
      } finally {
        setScanning(false);
      }
    },
    [coords.lat, coords.lng, description, uploadedFile, imageUrl, category, title, showToast]
  );

  const handleFileChange = async (file: File | null) => {
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Upload failed");

      setUploadedFile(file);
      setImageUrl(data.url);
      showToast("Photo Uploaded", "Running AI Vision Triage & Hotspot Radar...", "info");
      await runAiScan({ file, customUrl: data.url });
    } catch (err) {
      showToast(
        "Upload Failed",
        err instanceof Error ? err.message : "Unable to upload file",
        "error"
      );
    } finally {
      setUploading(false);
    }
  };

  const handleSampleSelect = async (preset: (typeof SAMPLE_PRESETS)[number]) => {
    setUploadedFile(null);
    setImageUrl(preset.url);
    setDescription(preset.desc);
    setCategory(preset.hint);
    await runAiScan({
      file: null,
      customUrl: preset.url,
      customDesc: preset.desc,
      hintCat: preset.hint,
    });
  };

  const handlePickCoords = useCallback(
    async (lat: number, lng: number) => {
      setCoords({ lat, lng });
      setAddress(`GPS (${lat.toFixed(4)}, ${lng.toFixed(4)})`);
      // Refresh duplicate cluster radar at new coordinates
      try {
        const res = await fetch("/api/ai/analyze", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            imageUrl,
            filename: imageUrl,
            description,
            hintCategory: category,
            latitude: lat,
            longitude: lng,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          setNearbyMatches(data.nearbyMatches ?? []);
        }
      } catch {
        // Ignore silent radar check error
      }
    },
    [imageUrl, description, category]
  );

  const handleCorroborateExisting = async (matchId: string) => {
    setBoostingId(matchId);
    try {
      const res = await fetch(`/api/issues/${matchId}/corroborate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ actorName: reporterName }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to corroborate");
      onCorroborated(data.issue);
      showToast(
        "Priority Boosted!",
        `Corroborated existing hotspot report instead of duplicating.`,
        "success"
      );
      onClose();
    } catch (err) {
      showToast(
        "Error",
        err instanceof Error ? err.message : "Could not boost priority",
        "error"
      );
    } finally {
      setBoostingId(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !description.trim() || !address.trim()) {
      showToast("Missing Details", "Please provide a title, description, and location.", "error");
      return;
    }

    setSubmitting(true);
    try {
      const urgencyTier = urgencyFromSeverity(severityScore);
      const res = await fetch("/api/issues", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          description,
          category,
          severityScore,
          urgencyTier,
          latitude: coords.lat,
          longitude: coords.lng,
          address,
          neighborhood,
          beforeImageUrl: imageUrl,
          reporterName,
          assignedTeam: analysis?.suggestedTeam ?? null,
          ecoImpactSummary:
            analysis?.ecoImpactSummary ??
            `${category} hazard detected requiring timely remediation.`,
          co2RiskKg: analysis?.co2RiskKg ?? 18.5,
          safetyPrecautions: analysis?.safetyPrecautions ?? [
            "Maintain safe perimeter around affected area.",
          ],
          actionPlan: analysis?.actionPlan ?? [
            "Dispatch environmental assessment crew.",
          ],
          aiConfidence: analysis?.aiConfidence ?? 88,
          aiSource: analysis?.aiSource ?? "local-heuristic",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to submit report");

      onCreated(data.issue);
      showToast("Report Submitted & AI Triaged", data.issue.title, "success");
      setTitle("");
      setDescription("");
      setAnalysis(null);
      setNearbyMatches([]);
      onClose();
    } catch (err) {
      showToast(
        "Submission Failed",
        err instanceof Error ? err.message : "Unable to save report",
        "error"
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 18 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 18 }}
            transition={{ type: "spring", stiffness: 320, damping: 28 }}
            className="relative z-10 w-full max-w-5xl max-h-[92vh] overflow-y-auto rounded-3xl border border-emerald-500/20 bg-white dark:bg-[#0b1813] shadow-2xl"
          >
            {/* Header */}
            <div className="sticky top-0 z-20 flex items-center justify-between px-6 py-4 border-b border-slate-200/80 dark:border-white/10 bg-white/90 dark:bg-[#0b1813]/95 backdrop-blur-md">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                    Report Environmental Issue
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    AI Vision Triage + 250m Duplicate Hotspot Radar
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl p-2 text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Left Column: Image Upload + AI Scanner + Map Picker */}
              <div className="lg:col-span-5 space-y-5">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                      1. Evidence Photo &amp; AI Scanner
                    </label>
                    {uploading && (
                      <span className="text-xs text-emerald-600 flex items-center gap-1">
                        <Loader2 className="w-3 h-3 animate-spin" /> Uploading...
                      </span>
                    )}
                  </div>

                  {/* Preview with AI Scanner Beam */}
                  <div className="relative aspect-[16/10] w-full rounded-2xl overflow-hidden border border-emerald-500/25 bg-slate-900">
                    <img
                      src={imageUrl}
                      alt="Issue evidence preview"
                      className="w-full h-full object-cover"
                    />

                    {/* AI Scanner Beam Overlay */}
                    <AnimatePresence>
                      {scanning && (
                        <motion.div
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          exit={{ opacity: 0 }}
                          className="absolute inset-0 bg-slate-950/45 backdrop-blur-[1px] flex flex-col justify-end p-3"
                        >
                          <motion.div
                            animate={{ top: ["4%", "92%", "4%"] }}
                            transition={{
                              duration: 1.4,
                              repeat: Infinity,
                              ease: "easeInOut",
                            }}
                            className="absolute left-0 right-0 h-1 bg-gradient-to-r from-transparent via-emerald-400 to-transparent shadow-[0_0_24px_6px_rgba(52,211,153,0.85)]"
                          />
                          <div className="relative z-10 rounded-xl bg-slate-950/85 border border-emerald-400/40 px-3 py-2 flex items-center gap-2.5 text-emerald-300">
                            <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                            <span className="text-xs font-mono font-semibold">
                              {SCAN_STEPS[scanStepIndex]}
                            </span>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  {/* Upload input + Quick sample buttons */}
                  <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload Photo</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)}
                      />
                    </label>
                    <span className="text-[11px] text-slate-400">or try sample:</span>
                    {SAMPLE_PRESETS.map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => handleSampleSelect(preset)}
                        className="rounded-lg border border-slate-200 dark:border-white/10 px-2 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:border-emerald-500/50 hover:text-emerald-600 transition-colors cursor-pointer"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Location Picker */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-emerald-500" />
                      2. Click Map to Set GPS Pin
                    </label>
                    <span className="text-[11px] font-mono text-slate-500">
                      {coords.lat.toFixed(4)}, {coords.lng.toFixed(4)}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {NEIGHBORHOOD_PRESETS.slice(0, 4).map((preset) => (
                      <button
                        key={preset.name}
                        type="button"
                        onClick={() => {
                          setNeighborhood(preset.name);
                          setAddress(preset.address);
                          handlePickCoords(preset.latitude, preset.longitude);
                        }}
                        className={`rounded-lg px-2 py-1 text-[11px] font-semibold border transition-colors cursor-pointer ${
                          neighborhood === preset.name
                            ? "bg-emerald-600 text-white border-emerald-600"
                            : "border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:border-emerald-500/40"
                        }`}
                      >
                        {preset.name.split(" ")[0]}
                      </button>
                    ))}
                  </div>

                  <HotspotMap
                    issues={existingIssues}
                    pickerMode
                    pickedCoords={coords}
                    onPickCoords={handlePickCoords}
                    heightClass="h-[220px]"
                  />
                </div>
              </div>

              {/* Right Column: Duplicate Radar + AI Results + Form */}
              <div className="lg:col-span-7 space-y-4">
                {/* Duplicate & Hotspot Cluster Radar Alert */}
                <AnimatePresence>
                  {nearbyMatches.length > 0 && (
                    <motion.div
                      initial={{ opacity: 0, y: -8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      className="rounded-2xl border border-amber-500/40 bg-amber-50/90 dark:bg-amber-950/35 p-4 space-y-2.5"
                    >
                      <div className="flex items-start gap-2.5">
                        <Radar className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5 animate-pulse" />
                        <div>
                          <h3 className="text-sm font-bold text-amber-900 dark:text-amber-200">
                            Nearby Hotspot Cluster Detected (&lt; 250m)
                          </h3>
                          <p className="text-xs text-amber-800/80 dark:text-amber-300/80">
                            Instead of creating duplicate clutter, you can corroborate an existing open report to boost its dispatch priority!
                          </p>
                        </div>
                      </div>

                      <div className="space-y-2">
                        {nearbyMatches.map((m) => (
                          <div
                            key={m.id}
                            className="flex items-center justify-between gap-3 rounded-xl bg-white/90 dark:bg-slate-900/80 border border-amber-500/20 p-2.5"
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                {m.title}
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                {m.distanceMeters}m away • {m.category} • {m.corroborations} corroborations
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleCorroborateExisting(m.id)}
                              disabled={boostingId === m.id}
                              className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-amber-600 hover:bg-amber-500 text-white px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60"
                            >
                              <Flame className="w-3.5 h-3.5" />
                              <span>
                                {boostingId === m.id
                                  ? "Boosting..."
                                  : "Corroborate & Boost"}
                              </span>
                            </button>
                          </div>
                        ))}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Your Name
                    </label>
                    <input
                      type="text"
                      value={reporterName}
                      onChange={(e) => setReporterName(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                      placeholder="Alex Rivera"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Neighborhood / Zone
                    </label>
                    <select
                      value={neighborhood}
                      onChange={(e) => {
                        const found = NEIGHBORHOOD_PRESETS.find((p) => p.name === e.target.value);
                        setNeighborhood(e.target.value);
                        if (found) {
                          setAddress(found.address);
                          handlePickCoords(found.latitude, found.longitude);
                        }
                      }}
                      className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                    >
                      {NEIGHBORHOOD_PRESETS.map((p) => (
                        <option key={p.name} value={p.name}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Issue Description &amp; Hazard Cues
                    </label>
                    <button
                      type="button"
                      onClick={() => runAiScan()}
                      disabled={scanning}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60"
                    >
                      <Bot className="w-3.5 h-3.5" />
                      <span>{scanning ? "Scanning..." : "Run AI Vision Triage"}</span>
                    </button>
                  </div>
                  <textarea
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Describe what you observe (e.g., overflowing trash pile, chemical odor near creek, clogged storm drain flooding crosswalk)..."
                    className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                  />
                </div>

                {/* AI Triage Intelligence Output Card */}
                {analysis && (
                  <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="rounded-2xl border border-emerald-500/25 bg-emerald-50/60 dark:bg-emerald-950/30 p-3.5 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800 dark:text-emerald-300">
                        <CheckCircle2 className="w-4 h-4" />
                        AI Triage Complete ({analysis.aiConfidence}% confidence •{" "}
                        {analysis.aiSource === "gemini-vision"
                          ? "Gemini Vision"
                          : "Smart Local AI"}
                        )
                      </span>
                      <UrgencyBadge urgency={urgencyFromSeverity(severityScore)} />
                    </div>
                    <p className="text-xs text-slate-700 dark:text-slate-300">
                      <strong className="font-semibold">Eco-Impact:</strong>{" "}
                      {analysis.ecoImpactSummary}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                      <div className="rounded-lg bg-white/70 dark:bg-white/5 p-2">
                        <p className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1 mb-1">
                          <ShieldAlert className="w-3.5 h-3.5 text-amber-500" />
                          Safety Precautions
                        </p>
                        <ul className="list-disc pl-4 space-y-0.5">
                          {analysis.safetyPrecautions.slice(0, 2).map((tip, idx) => (
                            <li key={idx}>{tip}</li>
                          ))}
                        </ul>
                      </div>
                      <div className="rounded-lg bg-white/70 dark:bg-white/5 p-2">
                        <p className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1 mb-1">
                          <AlertTriangle className="w-3.5 h-3.5 text-emerald-500" />
                          Suggested Action Plan
                        </p>
                        <ul className="list-disc pl-4 space-y-0.5">
                          {analysis.actionPlan.slice(0, 2).map((step, idx) => (
                            <li key={idx}>{step}</li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </motion.div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Issue Title
                    </label>
                    <input
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="Concise hazard headline"
                      className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Street Address / Landmark
                    </label>
                    <input
                      type="text"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="123 Greenway Ave"
                      className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-center">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Category
                    </label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                    >
                      {ISSUE_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Severity Score: {severityScore}/100
                      </label>
                      <UrgencyBadge urgency={urgencyFromSeverity(severityScore)} />
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={100}
                      value={severityScore}
                      onChange={(e) => setSeverityScore(Number(e.target.value))}
                      className="w-full accent-emerald-600 cursor-pointer"
                    />
                  </div>
                </div>

                <div className="pt-2 flex items-center justify-end gap-3 border-t border-slate-200/80 dark:border-white/10">
                  <button
                    type="button"
                    onClick={onClose}
                    className="rounded-xl border border-slate-200 dark:border-white/10 px-4 py-2.5 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting || scanning}
                    className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white px-5 py-2.5 text-sm font-semibold shadow-lg shadow-emerald-600/20 transition-all cursor-pointer disabled:opacity-60"
                  >
                    {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>{submitting ? "Submitting..." : "Submit Report"}</span>
                  </button>
                </div>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
