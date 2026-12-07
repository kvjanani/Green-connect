import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const content = String(body.content ?? "").trim();
    const authorName = String(body.authorName ?? "Community Member").trim() || "Community Member";
    const authorRole = String(body.authorRole ?? "Citizen").trim() || "Citizen";

    if (!content) {
      return NextResponse.json({ error: "Comment content cannot be empty." }, { status: 400 });
    }

    const issue = await prisma.issue.findUnique({ where: { id }, select: { id: true } });
    if (!issue) {
      return NextResponse.json({ error: "Issue not found." }, { status: 404 });
    }

    const comment = await prisma.comment.create({
      data: {
        issueId: id,
        authorName,
        authorRole,
        content,
      },
    });

    return NextResponse.json(
      {
        comment: {
          ...comment,
          createdAt: comment.createdAt.toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/issues/[id]/comments error:", err);
    return NextResponse.json({ error: "Failed to add comment." }, { status: 500 });
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const { searchParams } = new URL(req.url);
    const commentId = searchParams.get("commentId");

    if (!commentId) {
      return NextResponse.json({ error: "commentId query parameter is required." }, { status: 400 });
    }

    const existing = await prisma.comment.findFirst({
      where: { id: commentId, issueId: id },
    });

    if (!existing) {
      return NextResponse.json({ error: "Comment not found." }, { status: 404 });
    }

    await prisma.comment.delete({ where: { id: commentId } });
    return NextResponse.json({ deleted: true, commentId });
  } catch (err) {
    console.error("DELETE /api/issues/[id]/comments error:", err);
    return NextResponse.json({ error: "Failed to delete comment." }, { status: 500 });
  }
}
