"use client";

import dynamic from "next/dynamic";
import { IssueDTO } from "@/lib/types";

const HotspotMapInner = dynamic(() => import("./HotspotMapInner"), {
  ssr: false,
  loading: () => (
    <div className="w-full h-[460px] rounded-2xl border border-emerald-500/15 bg-slate-200/60 dark:bg-slate-800/40 animate-pulse flex items-center justify-center text-sm text-slate-500">
      Loading OpenStreetMap Geospatial Radar...
    </div>
  ),
});

interface HotspotMapProps {
  issues: IssueDTO[];
  selectedIssueId?: string | null;
  onSelectIssue?: (issue: IssueDTO) => void;
  pickerMode?: boolean;
  pickedCoords?: { lat: number; lng: number } | null;
  onPickCoords?: (lat: number, lng: number) => void;
  heightClass?: string;
}

export function HotspotMap(props: HotspotMapProps) {
  return <HotspotMapInner {...props} />;
}
