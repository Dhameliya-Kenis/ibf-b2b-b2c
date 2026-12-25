import { NextResponse } from "next/server";
import { prisma } from "@/lib/server/prisma";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const deep = searchParams.get("deep") === "1";

  if (deep) {
    try {
      await prisma.$queryRaw`SELECT 1`;
      return NextResponse.json(
        {
          status: "ok",
          service: "ibf-commerce",
          db: "connected",
          timestamp: new Date().toISOString(),
        },
        {
          status: 200,
          headers: { "Cache-Control": "no-store" },
        }
      );
    } catch {
      return NextResponse.json(
        {
          status: "degraded",
          service: "ibf-commerce",
          db: "unreachable",
          timestamp: new Date().toISOString(),
        },
        {
          status: 503,
          headers: { "Cache-Control": "no-store" },
        }
      );
    }
  }

  return NextResponse.json(
    {
      status: "ok",
      service: "ibf-commerce",
      timestamp: new Date().toISOString(),
    },
    {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    }
  );
}

export async function HEAD() {
  return new NextResponse(null, {
    status: 200,
    headers: { "Cache-Control": "no-store" },
  });
}
