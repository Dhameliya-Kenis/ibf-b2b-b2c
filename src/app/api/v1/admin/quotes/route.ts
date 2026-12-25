import { NextResponse } from "next/server";
import { getCachedAdminQuotes } from "@/lib/server/catalog-cache";
import { requireRole } from "@/lib/server/api-helpers";

export async function GET(req: Request) {
  const auth = await requireRole(req, ["ADMIN"]);
  if ("error" in auth) return auth.error;

  const quotes = await getCachedAdminQuotes();
  return NextResponse.json({ quotes });
}
