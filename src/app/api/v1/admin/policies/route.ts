import { NextResponse } from "next/server";
import { getCachedAllPolicies } from "@/lib/server/catalog-cache";
import { requireRole } from "@/lib/server/api-helpers";

export async function GET(req: Request) {
  const auth = await requireRole(req, ["ADMIN"]);
  if ("error" in auth) return auth.error;

  const policies = await getCachedAllPolicies();
  return NextResponse.json({ policies });
}
