import { NextResponse } from "next/server";
import type { ZodError } from "zod";
import { getFreshAuthContext, type AuthUser } from "./auth";
import type { UserRole } from "@/lib/core/types";
import { extractZodFieldErrors } from "@/lib/core/schemas";

export function jsonError(
  message: string,
  status = 400,
  details?: unknown
): NextResponse {
  return NextResponse.json(
    { error: message, ...(details ? { details } : {}) },
    { status }
  );
}

export function zodErrorResponse(err: ZodError): NextResponse {
  const { message, fieldErrors } = extractZodFieldErrors(err);
  return NextResponse.json(
    {
      error: message,
      fieldErrors,
      details: {
        issues: err.issues.map((i) => ({
          path: i.path.join("."),
          message: i.message,
        })),
      },
    },
    { status: 422 }
  );
}

export async function requireAuth(
  req: Request
): Promise<{ user: AuthUser } | { error: NextResponse }> {
  const user = await getFreshAuthContext(req);
  if (!user) {
    return { error: jsonError("Authentication required", 401) };
  }
  return { user };
}

export async function requireRole(
  req: Request,
  allowedRoles: UserRole[]
): Promise<{ user: AuthUser } | { error: NextResponse }> {
  const auth = await requireAuth(req);
  if ("error" in auth) return auth;
  if (!allowedRoles.includes(auth.user.role)) {
    return { error: jsonError("Forbidden: insufficient permissions", 403) };
  }
  return auth;
}
