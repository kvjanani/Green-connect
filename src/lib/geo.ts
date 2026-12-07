export interface NeighborhoodPreset {
  name: string;
  address: string;
  latitude: number;
  longitude: number;
}

export const NEIGHBORHOOD_PRESETS: NeighborhoodPreset[] = [
  {
    name: "Riverfront Eco-District",
    address: "420 Riverwalk Blvd, Sector 2",
    latitude: 37.7812,
    longitude: -122.4085,
  },
  {
    name: "Downtown Civic Core",
    address: "118 Market Plaza, Central Ward",
    latitude: 37.7749,
    longitude: -122.4194,
  },
  {
    name: "Mission Creek Basin",
    address: "845 Valencia Creek Way",
    latitude: 37.7618,
    longitude: -122.4216,
  },
  {
    name: "East Harbor Industrial",
    address: "1900 Pier Access Rd, Dock 4",
    latitude: 37.7684,
    longitude: -122.3895,
  },
  {
    name: "Oakridge Parklands",
    address: "310 Elm Canopy Trail",
    latitude: 37.7715,
    longitude: -122.4422,
  },
  {
    name: "Sunset Solar Corridor",
    address: "1420 Irving Transit Ave",
    latitude: 37.7639,
    longitude: -122.4731,
  },
];

/**
 * Computes Haversine great-circle distance in meters between two WGS84 coordinates.
 */
export function haversineDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

/**
 * Computes SLA deadline based on urgency tier from creation time.
 */
export function computeSlaDeadline(urgencyTier: string, fromDate = new Date()): Date {
  const hoursByTier: Record<string, number> = {
    Critical: 12,
    High: 36,
    Moderate: 72,
    Low: 168,
  };
  const hours = hoursByTier[urgencyTier] ?? 72;
  return new Date(fromDate.getTime() + hours * 3600 * 1000);
}

/**
 * Computes composite Neighborhood Eco-Health Score (0-100) from current issues.
 */
export function computeEcoHealthScore(
  issues: Array<{
    status: string;
    severityScore: number;
    urgencyTier: string;
    corroborations: number;
  }>
): number {
  if (issues.length === 0) return 96;
  let penalty = 0;
  let bonus = 0;

  for (const issue of issues) {
    const isClosed = issue.status === "Resolved" || issue.status === "Verified";
    if (isClosed) {
      bonus += issue.status === "Verified" ? 3.5 : 2.0;
    } else {
      const tierWeight =
        issue.urgencyTier === "Critical"
          ? 1.4
          : issue.urgencyTier === "High"
            ? 1.0
            : issue.urgencyTier === "Moderate"
              ? 0.65
              : 0.35;
      penalty += (issue.severityScore / 15) * tierWeight + Math.min(issue.corroborations, 10) * 0.25;
    }
  }

  const raw = 92 - penalty + bonus;
  return Math.max(18, Math.min(99, Math.round(raw)));
}
