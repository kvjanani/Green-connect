import { NextResponse } from "next/server";
import { computeEcoHealthScore, computeSlaDeadline } from "@/lib/geo";
import { prisma } from "@/lib/prisma";
import { serializeIssue } from "@/lib/serializers";
import { urgencyFromSeverity } from "@/lib/types";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const search = searchParams.get("search")?.trim() ?? "";
    const category = searchParams.get("category")?.trim() ?? "";
    const urgency = searchParams.get("urgency")?.trim() ?? "";
    const status = searchParams.get("status")?.trim() ?? "";
    const sort = searchParams.get("sort")?.trim() ?? "priority";

    const where: Record<string, unknown> = {};
    if (category && category !== "All") where.category = category;
    if (urgency && urgency !== "All") where.urgencyTier = urgency;
    if (status && status !== "All") where.status = status;
    if (search) {
      where.OR = [
        { title: { contains: search } },
        { description: { contains: search } },
        { address: { contains: search } },
        { neighborhood: { contains: search } },
        { category: { contains: search } },
      ];
    }

    const orderBy =
      sort === "newest"
        ? [{ createdAt: "desc" as const }]
        : sort === "corroborations"
          ? [{ corroborations: "desc" as const }, { severityScore: "desc" as const }]
          : [{ severityScore: "desc" as const }, { corroborations: "desc" as const }];

    const [issues, allIssuesForMetrics, pledgesAgg] = await Promise.all([
      prisma.issue.findMany({
        where,
        orderBy,
        include: {
          _count: {
            select: { updates: true, pledges: true, comments: true },
          },
          pledges: {
            orderBy: { createdAt: "desc" },
            take: 3,
          },
        },
      }),
      prisma.issue.findMany({
        select: {
          status: true,
          severityScore: true,
          urgencyTier: true,
          corroborations: true,
          createdAt: true,
          resolvedAt: true,
        },
      }),
      prisma.volunteerPledge.aggregate({
        _sum: { pointsEarned: true, hoursPledged: true },
        _count: { id: true },
      }),
    ]);

    const activeHotspots = allIssuesForMetrics.filter(
      (i) => i.status !== "Resolved" && i.status !== "Verified"
    ).length;
    const criticalCount = allIssuesForMetrics.filter(
      (i) => i.urgencyTier === "Critical" && i.status !== "Resolved" && i.status !== "Verified"
    ).length;

    const resolvedItems = allIssuesForMetrics.filter((i) => i.resolvedAt);
    const avgResolutionHours =
      resolvedItems.length > 0
        ? Math.round(
            resolvedItems.reduce((acc, item) => {
              const diff =
                (item.resolvedAt!.getTime() - item.createdAt.getTime()) / 3600000;
              return acc + Math.max(1, diff);
            }, 0) / resolvedItems.length
          )
        : 24;

    const ecoHealthScore = computeEcoHealthScore(allIssuesForMetrics);

    return NextResponse.json({
      issues: issues.map(serializeIssue),
      metrics: {
        totalReports: allIssuesForMetrics.length,
        activeHotspots,
        criticalCount,
        avgResolutionHours,
        ecoHealthScore,
        totalGreenPoints: pledgesAgg._sum.pointsEarned ?? 0,
        totalVolunteers: pledgesAgg._count.id ?? 0,
      },
    });
  } catch (err) {
    console.error("GET /api/issues error:", err);
    return NextResponse.json(
      { error: "Failed to fetch environmental issues." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();

    const title = String(body.title ?? "").trim();
    const description = String(body.description ?? "").trim();
    const category = String(body.category ?? "Illegal Dumping").trim();
    const address = String(body.address ?? "").trim();
    const neighborhood = String(body.neighborhood ?? "Downtown Civic Core").trim();
    const reporterName = String(body.reporterName ?? "Civic Reporter").trim() || "Civic Reporter";
    const beforeImageUrl = String(body.beforeImageUrl ?? "/samples/illegal-dumping-before.svg").trim();
    const latitude = Number(body.latitude);
    const longitude = Number(body.longitude);

    if (!title || !description || !address || Number.isNaN(latitude) || Number.isNaN(longitude)) {
      return NextResponse.json(
        { error: "Title, description, address, and valid GPS coordinates are required." },
        { status: 400 }
      );
    }

    const severityScore = Math.max(1, Math.min(100, Math.round(Number(body.severityScore) || 55)));
    const urgencyTier = String(body.urgencyTier || urgencyFromSeverity(severityScore));
    const ecoImpactSummary = String(
      body.ecoImpactSummary ?? "Localized environmental hazard flagged for municipal review."
    );
    const co2RiskKg = Number(body.co2RiskKg) || 15;
    const safetyPrecautions = Array.isArray(body.safetyPrecautions)
      ? JSON.stringify(body.safetyPrecautions.map(String))
      : JSON.stringify(["Keep a safe perimeter until inspection completes."]);
    const actionPlan = Array.isArray(body.actionPlan)
      ? JSON.stringify(body.actionPlan.map(String))
      : JSON.stringify(["Dispatch local assessment crew."]);

    const aiConfidence = Math.max(50, Math.min(99, Math.round(Number(body.aiConfidence) || 89)));
    const aiSource = String(body.aiSource || "local-heuristic");
    const assignedTeam = body.assignedTeam ? String(body.assignedTeam) : null;
    const initialStatus = "AI Triaged";

    const created = await prisma.issue.create({
      data: {
        title,
        description,
        category,
        severityScore,
        urgencyTier,
        status: initialStatus,
        latitude,
        longitude,
        address,
        neighborhood,
        beforeImageUrl,
        reporterName,
        assignedTeam,
        ecoImpactSummary,
        co2RiskKg,
        safetyPrecautions,
        actionPlan,
        aiConfidence,
        aiSource,
        slaDeadline: computeSlaDeadline(urgencyTier),
        updates: {
          create: [
            {
              status: "Reported",
              note: `Citizen report submitted at ${address}.`,
              actorName: reporterName,
              actorRole: "Citizen",
              imageUrl: beforeImageUrl,
            },
            {
              status: "AI Triaged",
              note: `AI Vision (${aiSource}) classified ${category} • Severity ${severityScore}/100 (${urgencyTier}).`,
              actorName: "GreenConnect Vision AI",
              actorRole: "System AI",
            },
          ],
        },
      },
      include: {
        updates: { orderBy: { createdAt: "asc" } },
        pledges: true,
        comments: true,
        _count: { select: { updates: true, pledges: true, comments: true } },
      },
    });

    return NextResponse.json({ issue: serializeIssue(created) }, { status: 201 });
  } catch (err) {
    console.error("POST /api/issues error:", err);
    return NextResponse.json(
      { error: "Failed to create environmental report." },
      { status: 500 }
    );
  }
}
