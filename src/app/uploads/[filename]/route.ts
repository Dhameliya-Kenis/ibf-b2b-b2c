import fs from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/server/prisma";

export const dynamic = "force-dynamic";

const MIME_BY_EXT: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
};

const SAFE_FILENAME_REGEX = /^[a-zA-Z0-9._-]+$/;

export async function GET(
  _req: Request,
  context: { params: Promise<{ filename: string }> }
) {
  const { filename } = await context.params;
  if (!filename || !SAFE_FILENAME_REGEX.test(filename) || filename.includes("..")) {
    return NextResponse.json({ error: "Invalid filename" }, { status: 400 });
  }

  const ext = path.extname(filename).toLowerCase();
  const contentType = MIME_BY_EXT[ext];
  if (!contentType) {
    return NextResponse.json({ error: "Unsupported file type" }, { status: 404 });
  }

  const headers: Record<string, string> = {
    "Content-Type": contentType,
    "Cache-Control": "public, max-age=31536000, immutable",
    "X-Content-Type-Options": "nosniff",
  };
  if (ext === ".svg") {
    headers["Content-Security-Policy"] = "sandbox";
  }

  const filePath = path.join(process.cwd(), "public", "uploads", filename);
  try {
    const buffer = await fs.readFile(filePath);
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers,
    });
  } catch {
    // Fallback to PostgreSQL-backed asset storage for ephemeral containers (Render Free)
    const dbAsset = await prisma.uploadedAsset.findUnique({
      where: { filename },
      select: { dataBase64: true, mimeType: true },
    });
    if (!dbAsset) {
      return NextResponse.json({ error: "File not found" }, { status: 404 });
    }
    const bytes = Buffer.from(dbAsset.dataBase64, "base64");
    return new NextResponse(new Uint8Array(bytes), {
      status: 200,
      headers: {
        ...headers,
        "Content-Type": dbAsset.mimeType || contentType,
      },
    });
  }
}
