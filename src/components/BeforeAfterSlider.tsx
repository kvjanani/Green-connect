"use client";

import { useRef, useState } from "react";
import { CheckCircle2, MoveHorizontal, ShieldCheck, ThumbsUp } from "lucide-react";

interface BeforeAfterSliderProps {
  beforeUrl: string;
  afterUrl: string;
  resolutionConfidence: number | null;
  resolutionSummary: string | null;
  verificationVotes: number;
  status: string;
  onVerifyVote: () => Promise<void>;
  verifying?: boolean;
}

export function BeforeAfterSlider({
  beforeUrl,
  afterUrl,
  resolutionConfidence,
  resolutionSummary,
  verificationVotes,
  status,
  onVerifyVote,
  verifying = false,
}: BeforeAfterSliderProps) {
  const [position, setPosition] = useState(52);
  const containerRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);

  const updateFromClientX = (clientX: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return;
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setPosition(Math.max(4, Math.min(96, pct)));
  };

  return (
    <div className="space-y-3">
      <div
        ref={containerRef}
        onPointerDown={(e) => {
          draggingRef.current = true;
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          updateFromClientX(e.clientX);
        }}
        onPointerMove={(e) => {
          if (draggingRef.current) updateFromClientX(e.clientX);
        }}
        onPointerUp={() => {
          draggingRef.current = false;
        }}
        className="relative w-full aspect-[16/10] rounded-2xl overflow-hidden border border-emerald-500/25 select-none touch-none cursor-ew-resize bg-slate-900 shadow-inner"
      >
        {/* After layer (full background) */}
        <img
          src={afterUrl}
          alt="After remediation"
          className="absolute inset-0 w-full h-full object-cover pointer-events-none"
        />

        {/* Before layer (clipped on left) */}
        <div
          className="absolute inset-0 overflow-hidden pointer-events-none"
          style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}
        >
          <img
            src={beforeUrl}
            alt="Before remediation"
            className="w-full h-full object-cover"
          />
        </div>

        {/* Labels */}
        <span className="absolute top-3 left-3 rounded-full bg-rose-600/90 text-white px-2.5 py-0.5 text-[11px] font-bold tracking-wide shadow">
          BEFORE
        </span>
        <span className="absolute top-3 right-3 rounded-full bg-emerald-600/90 text-white px-2.5 py-0.5 text-[11px] font-bold tracking-wide shadow">
          AFTER
        </span>

        {/* Draggable handle */}
        <div
          className="absolute top-0 bottom-0 w-0.5 bg-white shadow-[0_0_12px_rgba(0,0,0,0.6)] pointer-events-none"
          style={{ left: `${position}%` }}
        >
          <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 h-9 w-9 rounded-full bg-white text-emerald-700 shadow-lg border-2 border-emerald-500 flex items-center justify-center">
            <MoveHorizontal className="w-4 h-4" />
          </div>
        </div>
      </div>

      {/* Accessible range control fallback */}
      <input
        type="range"
        min={4}
        max={96}
        value={Math.round(position)}
        onChange={(e) => setPosition(Number(e.target.value))}
        aria-label="Before and after comparison slider"
        className="w-full accent-emerald-600 h-1.5 cursor-pointer"
      />

      {/* AI Resolution Verification Summary + Community Upvote */}
      <div className="rounded-xl border border-emerald-500/20 bg-emerald-50/70 dark:bg-emerald-950/30 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
              AI Resolution Confidence: {resolutionConfidence ?? 92}%
            </span>
          </div>
          {resolutionSummary && (
            <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
              {resolutionSummary}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={onVerifyVote}
          disabled={verifying}
          className="shrink-0 inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-600/30 bg-white dark:bg-emerald-900/40 hover:bg-emerald-600 hover:text-white text-emerald-700 dark:text-emerald-200 px-3 py-2 text-xs font-semibold transition-all cursor-pointer disabled:opacity-60"
        >
          {status === "Verified" ? (
            <CheckCircle2 className="w-4 h-4" />
          ) : (
            <ThumbsUp className="w-4 h-4" />
          )}
          <span>Verify Clean ({verificationVotes})</span>
        </button>
      </div>
    </div>
  );
}
