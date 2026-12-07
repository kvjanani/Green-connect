import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const volunteerName = String(body.volunteerName ?? "").trim();
    const squadName = String(body.squadName ?? "Green Squad Alpha").trim() || "Green Squad Alpha";
    const role = String(body.role ?? "Cleanup Volunteer").trim() || "Cleanup Volunteer";
    const hoursPledged = Math.max(0.5, Math.min(24, Number(body.hoursPledged) || 2));

    if (!volunteerName) {
      return NextResponse.json({ error: "Volunteer name is required." }, { status: 400 });
    }

    const issue = await prisma.issue.findUnique({ where: { id } });
    if (!issue) {
      return NextResponse.json({ error: "Issue not found." }, { status: 404 });
    }

    const pointsEarned = Math.round(hoursPledged * 80 + 40);

    const [pledge] = await prisma.$transaction([
      prisma.volunteerPledge.create({
        data: {
          issueId: id,
          volunteerName,
          squadName,
          hoursPledged,
          pointsEarned,
          role,
        },
      }),
      prisma.resolutionUpdate.create({
        data: {
          issueId: id,
          status: issue.status,
          note: `${volunteerName} joined ${squadName} (${role}, ${hoursPledged}h pledged • +${pointsEarned} GreenPoints).`,
          actorName: volunteerName,
          actorRole: "Eco-Squad",
        },
      }),
    ]);

    return NextResponse.json(
      {
        pledge: {
          ...pledge,
          createdAt: pledge.createdAt.toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/issues/[id]/pledges error:", err);
    return NextResponse.json({ error: "Failed to join cleanup squad." }, { status: 500 });
  }
}
