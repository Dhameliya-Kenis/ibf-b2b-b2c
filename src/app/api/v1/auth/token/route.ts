import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/server/prisma";
import { loginSchema } from "@/lib/core/schemas";
import { jsonError, zodErrorResponse } from "@/lib/server/api-helpers";
import { checkRateLimit, getClientIp } from "@/lib/server/rate-limit";
import { signMobileAccessToken } from "@/lib/server/auth";
import type { B2BApprovalStatus, UserRole } from "@/lib/core/types";

export async function POST(req: Request) {
  const ip = getClientIp(req.headers);
  const rl = checkRateLimit({
    key: `auth:token:${ip}`,
    limit: 15,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return jsonError("Too many login attempts. Please wait a minute.", 429);
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError("Invalid JSON body", 400);
  }

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return zodErrorResponse(parsed.error);
  }

  const user = await prisma.user.findUnique({
    where: { email: parsed.data.email },
    include: { b2bProfile: true },
  });
  if (!user) {
    return jsonError("Invalid email or password", 401);
  }

  const valid = await bcrypt.compare(parsed.data.password, user.passwordHash);
  if (!valid) {
    return jsonError("Invalid email or password", 401);
  }

  const authUser = {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role as UserRole,
    b2bStatus: user.b2bStatus as B2BApprovalStatus,
    companyName: user.b2bProfile?.companyName ?? null,
    gstin: user.b2bProfile?.gstin ?? null,
    b2bStateCode: user.b2bProfile?.stateCode ?? null,
  };

  const accessToken = await signMobileAccessToken(authUser);

  return NextResponse.json({
    accessToken,
    tokenType: "Bearer",
    expiresIn: 7 * 24 * 60 * 60,
    user: authUser,
  });
}
