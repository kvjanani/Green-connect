export const ISSUE_CATEGORIES = [
  "Illegal Dumping",
  "Clogged Storm Drain",
  "Water Contamination",
  "Fallen Tree",
  "Industrial Smoke",
  "Broken Solar Streetlight",
  "Park Litter",
  "Hazardous Waste",
] as const;

export type IssueCategory = (typeof ISSUE_CATEGORIES)[number];

export const ISSUE_STATUSES = [
  "Reported",
  "AI Triaged",
  "Assigned",
  "In Progress",
  "Resolved",
  "Verified",
] as const;

export type IssueStatus = (typeof ISSUE_STATUSES)[number];

export const URGENCY_TIERS = ["Critical", "High", "Moderate", "Low"] as const;
export type UrgencyTier = (typeof URGENCY_TIERS)[number];

export const MUNICIPAL_TEAMS = [
  "Sanitation Rapid Response",
  "Stormwater & Drainage Ops",
  "Environmental Hazmat Unit",
  "Urban Forestry Crew",
  "Air Quality Taskforce",
  "Clean Grid Maintenance",
  "Green Squad Alpha (Community)",
] as const;

export interface ResolutionUpdateDTO {
  id: string;
  issueId: string;
  status: string;
  note: string;
  actorName: string;
  actorRole: string;
  imageUrl: string | null;
  createdAt: string;
}

export interface VolunteerPledgeDTO {
  id: string;
  issueId: string;
  volunteerName: string;
  squadName: string;
  hoursPledged: number;
  pointsEarned: number;
  role: string;
  createdAt: string;
}

export interface CommentDTO {
  id: string;
  issueId: string;
  authorName: string;
  authorRole: string;
  content: string;
  createdAt: string;
}

export interface IssueDTO {
  id: string;
  title: string;
  description: string;
  category: string;
  severityScore: number;
  urgencyTier: string;
  status: string;
  latitude: number;
  longitude: number;
  address: string;
  neighborhood: string;
  beforeImageUrl: string;
  afterImageUrl: string | null;
  reporterName: string;
  assignedTeam: string | null;
  corroborations: number;
  verificationVotes: number;
  ecoImpactSummary: string;
  co2RiskKg: number;
  safetyPrecautions: string[];
  actionPlan: string[];
  aiConfidence: number;
  aiSource: string;
  resolutionConfidence: number | null;
  resolutionSummary: string | null;
  slaDeadline: string | null;
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
  updates?: ResolutionUpdateDTO[];
  pledges?: VolunteerPledgeDTO[];
  comments?: CommentDTO[];
  _count?: {
    updates: number;
    pledges: number;
    comments: number;
  };
}

export interface AITriageResult {
  category: IssueCategory;
  severityScore: number;
  urgencyTier: UrgencyTier;
  ecoImpactSummary: string;
  co2RiskKg: number;
  safetyPrecautions: string[];
  actionPlan: string[];
  suggestedTeam: string;
  aiConfidence: number;
  aiSource: "gemini-vision" | "local-heuristic";
  suggestedTitle: string;
}

export interface NearbyDuplicateMatch {
  id: string;
  title: string;
  category: string;
  status: string;
  urgencyTier: string;
  severityScore: number;
  corroborations: number;
  address: string;
  distanceMeters: number;
  beforeImageUrl: string;
}

export function urgencyFromSeverity(score: number): UrgencyTier {
  if (score >= 82) return "Critical";
  if (score >= 62) return "High";
  if (score >= 35) return "Moderate";
  return "Low";
}

export function parseStringArray(raw: string | string[] | null | undefined): string[] {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed.map(String);
  } catch {
    // Fallback to newline split
  }
  return raw
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
}
