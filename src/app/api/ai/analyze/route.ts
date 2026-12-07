import { NextResponse } from "next/server";
import fs from "node:fs/promises";
import path from "node:path";
import { analyzeEnvironmentalIssue } from "@/lib/ai-triage";
import { haversineDistanceMeters } from "@/lib/geo";
import { prisma } from "@/lib/prisma";
import { NearbyDuplicateMatch } from "@/lib/types";

export async function POST(req: Request) {
  try {
    const contentType = req.headers.get("content-type") || "";
    let filename = "";
    let description = "";
    let tags = "";
    let hintCategory = "";
    let imageBase64: string | undefined;
    let mimeType: string | undefined;
    let fileSizeBytes: number | undefined;
    let latitude: number | undefined;
    let longitude: number | undefined;

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const file = formData.get("file");
      description = String(formData.get("description") ?? "");
      tags = String(formData.get("tags") ?? "");
      hintCategory = String(formData.get("hintCategory") ?? "");
      const latRaw = formData.get("latitude");
      const lonRaw = formData.get("longitude");
      if (latRaw) latitude = Number(latRaw);
      if (lonRaw) longitude = Number(lonRaw);

      if (file instanceof File && file.size > 0) {
        filename = file.name;
        fileSizeBytes = file.size;
        mimeType = file.type || "image/png";
        const buf = Buffer.from(await file.arrayBuffer());
        // Gemini vision supports raster images; skip base64 for SVGs
        if (!mimeType.includes("svg")) {
          imageBase64 = buf.toString("base64");
        }
      }
    } else {
      const body = await req.json();
      filename = String(body.filename ?? body.imageUrl ?? "");
      description = String(body.description ?? "");
      tags = String(body.tags ?? "");
      hintCategory = String(body.hintCategory ?? "");
      latitude = typeof body.latitude === "number" ? body.latitude : undefined;
      longitude = typeof body.longitude === "number" ? body.longitude : undefined;

      if (typeof body.imageUrl === "string" && body.imageUrl.startsWith("/uploads/")) {
        const localPath = path.join(process.cwd(), "public", body.imageUrl.replace(/^\//, ""));
        try {
          const buf = await fs.readFile(localPath);
          fileSizeBytes = buf.byteLength;
          if (!localPath.endsWith(".svg")) {
            imageBase64 = buf.toString("base64");
            mimeType = localPath.endsWith(".png") ? "image/png" : "image/jpeg";
          }
        } catch {
          // Ignore missing file on disk
        }
      }
    }

    const analysis = await analyzeEnvironmentalIssue({
      filename,
      description,
      tags,
      hintCategory,
      imageBase64,
      mimeType,
      fileSizeBytes,
    });

    // Duplicate & Hotspot Cluster Radar (~250m)
    let nearbyMatches: NearbyDuplicateMatch[] = [];
    if (
      typeof latitude === "number" &&
      !Number.isNaN(latitude) &&
      typeof longitude === "number" &&
      !Number.isNaN(longitude)
    ) {
      const openIssues = await prisma.issue.findMany({
        where: {
          status: { notIn: ["Resolved", "Verified"] },
        },
        select: {
          id: true,
          title: true,
          category: true,
          status: true,
          urgencyTier: true,
          severityScore: true,
          corroborations: true,
          address: true,
          latitude: true,
          longitude: true,
          beforeImageUrl: true,
        },
      });

      nearbyMatches = openIssues
        .map((issue) => ({
          ...issue,
          distanceMeters: haversineDistanceMeters(
            latitude!,
            longitude!,
            issue.latitude,
            issue.longitude
          ),
        }))
        .filter(
          (item) =>
            item.distanceMeters <= 250 &&
            (item.category === analysis.category || item.distanceMeters <= 120)
        )
        .sort((a, b) => a.distanceMeters - b.distanceMeters)
        .slice(0, 4);
    }

    return NextResponse.json({
      analysis,
      nearbyMatches,
    });
  } catch (err) {
    console.error("AI analyze error:", err);
    return NextResponse.json(
      { error: "Failed to run environmental AI triage." },
      { status: 500 }
    );
  }
}
