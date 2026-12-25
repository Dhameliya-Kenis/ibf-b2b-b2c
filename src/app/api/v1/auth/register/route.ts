import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { prisma } from "@/lib/server/prisma";
import { registerSchema } from "@/lib/core/schemas";
import { jsonError, zodErrorResponse } from "@/lib/server/api-helpers";
import { checkRateLimit, getClientIp } from "@/lib/server/rate-limit";
import { signMobileAccessToken } from "@/lib/server/auth";
import { mergeGuestCartIntoUserCart } from "@/lib/server/cart-service";

export async function POST(req: Request) {
  const ip = getClientIp(req.headers);
  const rl = checkRateLimit({
    key: `auth:register:${ip}`,
    limit: 10,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return jsonError("Too many registration attempts. Please try again shortly.", 429);
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError("Invalid JSON body", 400);
  }

  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) {
    return zodErrorResponse(parsed.error);
  }

  const existing = await prisma.user.findUnique({
    where: { email: parsed.data.email },
  });
  if (existing) {
    return jsonError("An account with this email already exists.", 409);
  }

  const passwordHash = await bcrypt.hash(parsed.data.password, 10);
  const user = await prisma.user.create({
    data: {
      name: parsed.data.name,
      email: parsed.data.email,
      passwordHash,
      phone: parsed.data.phone ?? null,
      role: "CUSTOMER_B2C",
      b2bStatus: "NONE",
    },
  });

  const cookieStore = await cookies();
  const guestToken = cookieStore.get("ibf_guest_cart")?.value ?? null;
  await mergeGuestCartIntoUserCart(user.id, guestToken);

  const accessToken = await signMobileAccessToken({
    id: user.id,
    email: user.email,
    name: user.name,
    role: "CUSTOMER_B2C",
    b2bStatus: "NONE",
  });

  return NextResponse.json(
    {
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        b2bStatus: user.b2bStatus,
      },
      accessToken,
    },
    { status: 201 }
  );
}
