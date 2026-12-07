import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { serializeIssue } from "@/lib/serializers";
import { urgencyFromSeverity } from "@/lib/types";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json().catch(() => ({}));
    const type = String(body.type || "corroborate");
    const actorName = String(body.actorName || "Nearby Resident").trim() || "Nearby Resident";

    const existing = await prisma.issue.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Issue not found." }, { status: 404 });
    }

    if (type === "verify") {
      const nextVotes = existing.verificationVotes + 1;
      const shouldVerify = existing.status === "Resolved" && nextVotes >= 3;
      const updated = await prisma.issue.update({
        where: { id },
        data: {
          verificationVotes: nextVotes,
          ...(shouldVerify ? { status: "Verified" } : {}),
          updates: {
            create: {
              status: shouldVerify ? "Verified" : existing.status,
              note: shouldVerify
                ? `${actorName} cast verification vote #${nextVotes} — community threshold reached! Issue marked Verified.`
                : `${actorName} verified cleanup restoration on site (vote #${nextVotes}).`,
              actorName,
              actorRole: "Eco-Squad",
            },
          },
        },
        include: {
          updates: { orderBy: { createdAt: "asc" } },
          pledges: { orderBy: { createdAt: "desc" } },
          comments: { orderBy: { createdAt: "desc" } },
          _count: { select: { updates: true, pledges: true, comments: true } },
        },
      });
      return NextResponse.json({ issue: serializeIssue(updated) });
    }

    // Corroborate & Boost Priority
    const boostedSeverity = Math.min(99, existing.severityScore + 3);
    const nextUrgency = urgencyFromSeverity(boostedSeverity);

    const updated = await prisma.issue.update({
      where: { id },
      data: {
        corroborations: existing.corroborations + 1,
        severityScore: boostedSeverity,
        urgencyTier: nextUrgency,
        updates: {
          create: {
            status: existing.status,
            note: `${actorName} corroborated "Still Here" — priority boosted to ${boostedSeverity}/100 (${nextUrgency}).`,
            actorName,
            actorRole: "Citizen",
          },
        },
      },
      include: {
        updates: { orderBy: { createdAt: "asc" } },
        pledges: { orderBy: { createdAt: "desc" } },
        comments: { orderBy: { createdAt: "desc" } },
        _count: { select: { updates: true, pledges: true, comments: true } },
      },
    });

    return NextResponse.json({ issue: serializeIssue(updated) });
  } catch (err) {
    console.error("POST /api/issues/[id]/corroborate error:", err);
    return NextResponse.json({ error: "Failed to corroborate issue." }, { status: 500 });
  }
}
