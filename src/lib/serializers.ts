import type { Comment, Issue, ResolutionUpdate, VolunteerPledge } from "@prisma/client";
import { IssueDTO, parseStringArray } from "./types";

type FullIssueRecord = Issue & {
  updates?: ResolutionUpdate[];
  pledges?: VolunteerPledge[];
  comments?: Comment[];
  _count?: {
    updates: number;
    pledges: number;
    comments: number;
  };
};

export function serializeIssue(issue: FullIssueRecord): IssueDTO {
  return {
    id: issue.id,
    title: issue.title,
    description: issue.description,
    category: issue.category,
    severityScore: issue.severityScore,
    urgencyTier: issue.urgencyTier,
    status: issue.status,
    latitude: issue.latitude,
    longitude: issue.longitude,
    address: issue.address,
    neighborhood: issue.neighborhood,
    beforeImageUrl: issue.beforeImageUrl,
    afterImageUrl: issue.afterImageUrl,
    reporterName: issue.reporterName,
    assignedTeam: issue.assignedTeam,
    corroborations: issue.corroborations,
    verificationVotes: issue.verificationVotes,
    ecoImpactSummary: issue.ecoImpactSummary,
    co2RiskKg: issue.co2RiskKg,
    safetyPrecautions: parseStringArray(issue.safetyPrecautions),
    actionPlan: parseStringArray(issue.actionPlan),
    aiConfidence: issue.aiConfidence,
    aiSource: issue.aiSource,
    resolutionConfidence: issue.resolutionConfidence,
    resolutionSummary: issue.resolutionSummary,
    slaDeadline: issue.slaDeadline ? issue.slaDeadline.toISOString() : null,
    resolvedAt: issue.resolvedAt ? issue.resolvedAt.toISOString() : null,
    createdAt: issue.createdAt.toISOString(),
    updatedAt: issue.updatedAt.toISOString(),
    updates: issue.updates?.map((u) => ({
      id: u.id,
      issueId: u.issueId,
      status: u.status,
      note: u.note,
      actorName: u.actorName,
      actorRole: u.actorRole,
      imageUrl: u.imageUrl,
      createdAt: u.createdAt.toISOString(),
    })),
    pledges: issue.pledges?.map((p) => ({
      id: p.id,
      issueId: p.issueId,
      volunteerName: p.volunteerName,
      squadName: p.squadName,
      hoursPledged: p.hoursPledged,
      pointsEarned: p.pointsEarned,
      role: p.role,
      createdAt: p.createdAt.toISOString(),
    })),
    comments: issue.comments?.map((c) => ({
      id: c.id,
      issueId: c.issueId,
      authorName: c.authorName,
      authorRole: c.authorRole,
      content: c.content,
      createdAt: c.createdAt.toISOString(),
    })),
    _count: issue._count,
  };
}
