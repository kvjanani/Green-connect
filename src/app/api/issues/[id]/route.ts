import { NextResponse } from "next/server";
import fs from "node:fs/promises";
import path from "node:path";
import { verifyResolutionWithAI } from "@/lib/ai-triage";
import { computeSlaDeadline } from "@/lib/geo";
import { prisma } from "@/lib/prisma";
import { serializeIssue } from "@/lib/serializers";
import { ISSUE_STATUSES, urgencyFromSeverity } from "@/lib/types";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const issue = await prisma.issue.findUnique({
      where: { id },
      include: {
        updates: { orderBy: { createdAt: "asc" } },
        pledges: { orderBy: { createdAt: "desc" } },
        comments: { orderBy: { createdAt: "desc" } },
        _count: { select: { updates: true, pledges: true, comments: true } },
      },
    });

    if (!issue) {
      return NextResponse.json({ error: "Issue not found." }, { status: 404 });
    }

    return NextResponse.json({ issue: serializeIssue(issue) });
  } catch (err) {
    console.error("GET /api/issues/[id] error:", err);
    return NextResponse.json({ error: "Failed to fetch issue." }, { status: 500 });
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const existing = await prisma.issue.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Issue not found." }, { status: 404 });
    }

    const body = await req.json();
    const updateData: Record<string, unknown> = {};
    const timelineNotes: Array<{
      status: string;
      note: string;
      actorName: string;
      actorRole: string;
      imageUrl?: string | null;
    }> = [];

    if (typeof body.title === "string" && body.title.trim()) {
      updateData.title = body.title.trim();
    }
    if (typeof body.description === "string" && body.description.trim()) {
      updateData.description = body.description.trim();
    }
    if (typeof body.category === "string" && body.category.trim()) {
      updateData.category = body.category.trim();
    }
    if (typeof body.address === "string" && body.address.trim()) {
      updateData.address = body.address.trim();
    }
    if (typeof body.neighborhood === "string" && body.neighborhood.trim()) {
      updateData.neighborhood = body.neighborhood.trim();
    }
    if (typeof body.latitude === "number" && !Number.isNaN(body.latitude)) {
      updateData.latitude = body.latitude;
    }
    if (typeof body.longitude === "number" && !Number.isNaN(body.longitude)) {
      updateData.longitude = body.longitude;
    }
    if (typeof body.severityScore === "number" && !Number.isNaN(body.severityScore)) {
      const score = Math.max(1, Math.min(100, Math.round(body.severityScore)));
      updateData.severityScore = score;
      const tier = urgencyFromSeverity(score);
      updateData.urgencyTier = tier;
      if (tier !== existing.urgencyTier) {
        updateData.slaDeadline = computeSlaDeadline(tier, existing.createdAt);
      }
    }

    if (body.assignedTeam !== undefined) {
      updateData.assignedTeam = body.assignedTeam ? String(body.assignedTeam) : null;
      if (body.assignedTeam && body.assignedTeam !== existing.assignedTeam) {
        timelineNotes.push({
          status: typeof body.status === "string" ? body.status : existing.status,
          note: `Assigned response team: ${body.assignedTeam}.`,
          actorName: String(body.actorName || "Civic Dispatch"),
          actorRole: "Municipal Ops",
        });
      }
    }

    if (typeof body.afterImageUrl === "string" && body.afterImageUrl.trim()) {
      updateData.afterImageUrl = body.afterImageUrl.trim();
    }

    if (
      typeof body.status === "string" &&
      (ISSUE_STATUSES as readonly string[]).includes(body.status) &&
      body.status !== existing.status
    ) {
      updateData.status = body.status;

      if (body.status === "Resolved" || body.status === "Verified") {
        updateData.resolvedAt = existing.resolvedAt ?? new Date();
        const afterUrl = (updateData.afterImageUrl as string | undefined) || existing.afterImageUrl;

        let afterBase64: string | undefined;
        let afterMime: string | undefined;
        if (afterUrl && afterUrl.startsWith("/uploads/")) {
          const p = path.join(process.cwd(), "public", afterUrl.replace(/^\//, ""));
          try {
            const buf = await fs.readFile(p);
            if (!p.endsWith(".svg")) {
              afterBase64 = buf.toString("base64");
              afterMime = p.endsWith(".png") ? "image/png" : "image/jpeg";
            }
          } catch {
            // Optional file read
          }
        }

        const verification = await verifyResolutionWithAI({
          category: (updateData.category as string) || existing.category,
          resolutionNote: body.resolutionNote,
          afterImageBase64: afterBase64,
          afterMimeType: afterMime,
        });

        updateData.resolutionConfidence = verification.resolutionConfidence;
        updateData.resolutionSummary = verification.resolutionSummary;
      }

      timelineNotes.push({
        status: body.status,
        note:
          String(body.resolutionNote || "").trim() ||
          `Status transitioned from ${existing.status} to ${body.status}.`,
        actorName: String(body.actorName || updateData.assignedTeam || existing.assignedTeam || "Municipal Ops"),
        actorRole: body.status === "Verified" ? "Eco-Squad" : "Municipal Ops",
        imageUrl: (updateData.afterImageUrl as string | undefined) ?? null,
      });
    } else if (Object.keys(updateData).length > 0 && timelineNotes.length === 0) {
      timelineNotes.push({
        status: existing.status,
        note: "Report details updated via smart management console.",
        actorName: String(body.actorName || "Civic Coordinator"),
        actorRole: "Municipal Ops",
      });
    }

    const updated = await prisma.issue.update({
      where: { id },
      data: {
        ...updateData,
        ...(timelineNotes.length > 0
          ? {
              updates: {
                create: timelineNotes,
              },
            }
          : {}),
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
    console.error("PATCH /api/issues/[id] error:", err);
    return NextResponse.json({ error: "Failed to update issue." }, { status: 500 });
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const existing = await prisma.issue.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Issue not found." }, { status: 404 });
    }

    await prisma.issue.delete({ where: { id } });
    return NextResponse.json({ deleted: true, id });
  } catch (err) {
    console.error("DELETE /api/issues/[id] error:", err);
    return NextResponse.json({ error: "Failed to delete issue." }, { status: 500 });
  }
}
