import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/server/prisma";
import { jsonError, requireRole } from "@/lib/server/api-helpers";

const ALLOWED_TYPES = new Map<string, string>([
  ["image/png", ".png"],
  ["image/jpeg", ".jpg"],
  ["image/webp", ".webp"],
  ["image/svg+xml", ".svg"],
]);

export async function POST(req: Request) {
  const auth = await requireRole(req, ["ADMIN"]);
  if ("error" in auth) return auth.error;

  const formData = await req.formData();
  const file = formData.get("file");

  if (!file || !(file instanceof File)) {
    return jsonError("Image file is required", 400);
  }

  const ext = ALLOWED_TYPES.get(file.type);
  if (!ext) {
    return jsonError(
      "Unsupported file type. Upload PNG, JPG, WEBP, or SVG.",
      415
    );
  }

  if (file.size > 5 * 1024 * 1024) {
    return jsonError("Image exceeds 5MB limit", 413);
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const filename = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}${ext}`;

  // Persist in PostgreSQL so uploads survive ephemeral Free-tier restarts/deploys
  await prisma.uploadedAsset.create({
    data: {
      filename,
      mimeType: file.type,
      dataBase64: buffer.toString("base64"),
      sizeBytes: buffer.length,
    },
  });

  // Best-effort local disk cache for fast reads on stateful/local runs
  try {
    const uploadsDir = path.join(process.cwd(), "public", "uploads");
    await fs.mkdir(uploadsDir, { recursive: true });
    await fs.writeFile(path.join(uploadsDir, filename), buffer);
  } catch {
    // Ignore read-only/ephemeral disk errors since DB persistence succeeded
  }

  return NextResponse.json({ url: `/uploads/${filename}` }, { status: 201 });
}
