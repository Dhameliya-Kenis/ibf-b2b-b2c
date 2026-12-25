import { NextResponse } from "next/server";
import { getCachedPolicyBySlug } from "@/lib/server/catalog-cache";
import { jsonError } from "@/lib/server/api-helpers";

export async function GET(
  _req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const policy = await getCachedPolicyBySlug(slug);
  if (!policy) {
    return jsonError("Policy page not found", 404);
  }
  return NextResponse.json({ policy });
}
