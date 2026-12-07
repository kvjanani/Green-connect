"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import { IssueDTO } from "@/lib/types";

interface HotspotMapInnerProps {
  issues: IssueDTO[];
  selectedIssueId?: string | null;
  onSelectIssue?: (issue: IssueDTO) => void;
  pickerMode?: boolean;
  pickedCoords?: { lat: number; lng: number } | null;
  onPickCoords?: (lat: number, lng: number) => void;
  heightClass?: string;
}

const URGENCY_COLORS: Record<string, string> = {
  Critical: "#ef4444",
  High: "#f97316",
  Moderate: "#eab308",
  Low: "#10b981",
};

export default function HotspotMapInner({
  issues,
  selectedIssueId,
  onSelectIssue,
  pickerMode = false,
  pickedCoords,
  onPickCoords,
  heightClass = "h-[520px]",
}: HotspotMapInnerProps) {
  const mapElRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const pickerMarkerRef = useRef<L.CircleMarker | null>(null);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapElRef.current || mapRef.current) return;

    const initialCenter: [number, number] = pickedCoords
      ? [pickedCoords.lat, pickedCoords.lng]
      : [37.7735, -122.423];

    const map = L.map(mapElRef.current, {
      center: initialCenter,
      zoom: pickerMode ? 14 : 13,
      zoomControl: true,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(map);

    const layerGroup = L.layerGroup().addTo(map);
    mapRef.current = map;
    markersLayerRef.current = layerGroup;

    return () => {
      map.remove();
      mapRef.current = null;
      markersLayerRef.current = null;
      pickerMarkerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Handle picker clicks
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !pickerMode || !onPickCoords) return;

    const handleClick = (e: L.LeafletMouseEvent) => {
      onPickCoords(Number(e.latlng.lat.toFixed(5)), Number(e.latlng.lng.toFixed(5)));
    };

    map.on("click", handleClick);
    return () => {
      map.off("click", handleClick);
    };
  }, [pickerMode, onPickCoords]);

  // Sync picked coordinate pin
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !pickerMode || !pickedCoords) return;

    if (pickerMarkerRef.current) {
      pickerMarkerRef.current.setLatLng([pickedCoords.lat, pickedCoords.lng]);
    } else {
      pickerMarkerRef.current = L.circleMarker([pickedCoords.lat, pickedCoords.lng], {
        radius: 10,
        color: "#059669",
        weight: 3,
        fillColor: "#34d399",
        fillOpacity: 0.9,
      }).addTo(map);
    }
    map.panTo([pickedCoords.lat, pickedCoords.lng], { animate: true });
  }, [pickerMode, pickedCoords]);

  // Render issue markers
  useEffect(() => {
    const map = mapRef.current;
    const layer = markersLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();

    for (const issue of issues) {
      const isClosed = issue.status === "Resolved" || issue.status === "Verified";
      const color = isClosed ? "#10b981" : URGENCY_COLORS[issue.urgencyTier] ?? "#eab308";
      const isCriticalActive = issue.urgencyTier === "Critical" && !isClosed;
      const isSelected = issue.id === selectedIssueId;

      const iconHtml = `
        <div class="${isCriticalActive ? "critical-marker-pulse" : ""}" style="width:22px;height:22px;display:flex;align-items:center;justify-content:center;">
          <span style="
            width:${isSelected ? 18 : 14}px;
            height:${isSelected ? 18 : 14}px;
            border-radius:9999px;
            background:${color};
            border:2.5px solid #ffffff;
            box-shadow:0 2px 10px rgba(0,0,0,0.35);
            display:block;
          "></span>
        </div>
      `;

      const icon = L.divIcon({
        html: iconHtml,
        className: "",
        iconSize: [22, 22],
        iconAnchor: [11, 11],
      });

      const marker = L.marker([issue.latitude, issue.longitude], { icon });

      if (!pickerMode) {
        const popupEl = document.createElement("div");
        popupEl.className = "min-w-[210px] space-y-1.5";
        popupEl.innerHTML = `
          <div style="font-size:11px;font-weight:700;color:${color};text-transform:uppercase;letter-spacing:0.04em;">
            ${issue.urgencyTier} • ${issue.status}
          </div>
          <div style="font-size:13px;font-weight:700;color:#0f172a;line-height:1.3;">
            ${issue.title.replace(/</g, "&lt;")}
          </div>
          <div style="font-size:11px;color:#475569;">
            ${issue.category} • Severity ${issue.severityScore}/100
          </div>
          <div style="font-size:11px;color:#64748b;">
            ${issue.address.replace(/</g, "&lt;")}
          </div>
        `;

        if (onSelectIssue) {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.textContent = "Inspect Issue →";
          btn.style.cssText =
            "margin-top:6px;width:100%;padding:5px 10px;border-radius:8px;background:#059669;color:white;font-size:11px;font-weight:600;border:none;cursor:pointer;";
          btn.onclick = () => onSelectIssue(issue);
          popupEl.appendChild(btn);
        }

        marker.bindPopup(popupEl);
      }

      marker.addTo(layer);
    }
  }, [issues, selectedIssueId, onSelectIssue, pickerMode]);

  return (
    <div
      ref={mapElRef}
      className={`w-full ${heightClass} rounded-2xl overflow-hidden border border-emerald-500/20 shadow-sm z-10`}
    />
  );
}
