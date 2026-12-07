import { NextResponse } from "next/server";
import { computeEcoHealthScore } from "@/lib/geo";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    const [issues, pledges] = await Promise.all([
      prisma.issue.findMany({
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          title: true,
          category: true,
          status: true,
          urgencyTier: true,
          severityScore: true,
          neighborhood: true,
          corroborations: true,
          co2RiskKg: true,
          slaDeadline: true,
          resolvedAt: true,
          createdAt: true,
        },
      }),
      prisma.volunteerPledge.findMany({
        orderBy: { createdAt: "desc" },
      }),
    ]);

    // Category breakdown
    const categoryMap = new Map<
      string,
      { category: string; total: number; resolved: number; avgSeverity: number; severitySum: number; co2Kg: number }
    >();
    const statusMap = new Map<string, number>();
    const urgencyMap = new Map<string, number>();
    const neighborhoodMap = new Map<
      string,
      Array<{ status: string; severityScore: number; urgencyTier: string; corroborations: number }>
    >();

    for (const issue of issues) {
      const isClosed = issue.status === "Resolved" || issue.status === "Verified";
      const cat = categoryMap.get(issue.category) ?? {
        category: issue.category,
        total: 0,
        resolved: 0,
        avgSeverity: 0,
        severitySum: 0,
        co2Kg: 0,
      };
      cat.total += 1;
      if (isClosed) cat.resolved += 1;
      cat.severitySum += issue.severityScore;
      cat.avgSeverity = Math.round(cat.severitySum / cat.total);
      cat.co2Kg = Number((cat.co2Kg + issue.co2RiskKg).toFixed(1));
      categoryMap.set(issue.category, cat);

      statusMap.set(issue.status, (statusMap.get(issue.status) ?? 0) + 1);
      urgencyMap.set(issue.urgencyTier, (urgencyMap.get(issue.urgencyTier) ?? 0) + 1);

      const nList = neighborhoodMap.get(issue.neighborhood) ?? [];
      nList.push(issue);
      neighborhoodMap.set(issue.neighborhood, nList);
    }

    const categoryBreakdown = Array.from(categoryMap.values()).sort((a, b) => b.total - a.total);
    const statusDistribution = Array.from(statusMap.entries()).map(([status, count]) => ({
      status,
      count,
    }));
    const urgencyBreakdown = ["Critical", "High", "Moderate", "Low"].map((tier) => ({
      tier,
      count: urgencyMap.get(tier) ?? 0,
    }));

    const neighborhoodScores = Array.from(neighborhoodMap.entries())
      .map(([neighborhood, list]) => ({
        neighborhood,
        score: computeEcoHealthScore(list),
        activeCount: list.filter((i) => i.status !== "Resolved" && i.status !== "Verified").length,
        totalCount: list.length,
      }))
      .sort((a, b) => b.score - a.score);

    // Community Champions Leaderboard
    const champMap = new Map<
      string,
      {
        volunteerName: string;
        squadName: string;
        totalPoints: number;
        totalHours: number;
        missionsCount: number;
        topRole: string;
      }
    >();

    for (const p of pledges) {
      const entry = champMap.get(p.volunteerName) ?? {
        volunteerName: p.volunteerName,
        squadName: p.squadName,
        totalPoints: 0,
        totalHours: 0,
        missionsCount: 0,
        topRole: p.role,
      };
      entry.totalPoints += p.pointsEarned;
      entry.totalHours = Number((entry.totalHours + p.hoursPledged).toFixed(1));
      entry.missionsCount += 1;
      champMap.set(p.volunteerName, entry);
    }

    const leaderboard = Array.from(champMap.values()).sort(
      (a, b) => b.totalPoints - a.totalPoints
    );

    const co2MitigatedKg = Number(
      issues
        .filter((i) => i.status === "Resolved" || i.status === "Verified")
        .reduce((acc, i) => acc + i.co2RiskKg, 0)
        .toFixed(1)
    );
    const co2AtRiskKg = Number(
      issues
        .filter((i) => i.status !== "Resolved" && i.status !== "Verified")
        .reduce((acc, i) => acc + i.co2RiskKg, 0)
        .toFixed(1)
    );

    const now = Date.now();
    const activeCriticalSla = issues
      .filter(
        (i) =>
          i.urgencyTier === "Critical" &&
          i.status !== "Resolved" &&
          i.status !== "Verified" &&
          i.slaDeadline
      )
      .map((i) => ({
        id: i.id,
        title: i.title,
        neighborhood: i.neighborhood,
        status: i.status,
        slaDeadline: i.slaDeadline!.toISOString(),
        hoursRemaining: Number(
          ((i.slaDeadline!.getTime() - now) / 3600000).toFixed(1)
        ),
      }));

    return NextResponse.json({
      ecoHealthScore: computeEcoHealthScore(issues),
      totalIssues: issues.length,
      resolvedCount: issues.filter((i) => i.status === "Resolved" || i.status === "Verified").length,
      co2MitigatedKg,
      co2AtRiskKg,
      categoryBreakdown,
      statusDistribution,
      urgencyBreakdown,
      neighborhoodScores,
      leaderboard,
      activeCriticalSla,
    });
  } catch (err) {
    console.error("GET /api/analytics error:", err);
    return NextResponse.json({ error: "Failed to load analytics." }, { status: 500 });
  }
}
