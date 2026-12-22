import { NextResponse } from "next/server";
import { z } from "zod";
import {
  ADMIN_COOKIE_MAX_AGE_SECONDS,
  ADMIN_COOKIE_NAME,
  constantTimeStringEqual,
  createAdminCookieValue,
} from "@/lib/server/admin-auth";
import { claimAdminLoginAttempt } from "@/lib/server/admin-rate-limit";
import { hashIp } from "@/lib/server/security";

const loginSchema = z.object({ password: z.string().min(1).max(512) }).strict();
const noStore = { "Cache-Control": "no-store, max-age=0" };

// Authenticates the single environment-configured moderator and sets a signed, short-lived cookie.
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Enter the admin password." }, { status: 400, headers: noStore });
  }
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Enter the admin password." }, { status: 400, headers: noStore });
  }

  try {
    const visitorHash = hashIp(request);
    if (!(await claimAdminLoginAttempt(visitorHash))) {
      return NextResponse.json({ error: "Too many login attempts. Try again in 15 minutes." }, { status: 429, headers: noStore });
    }

    const configuredPassword = process.env.ADMIN_PASSWORD;
    if (!configuredPassword) throw new Error("ADMIN_PASSWORD is not configured");
    if (!constantTimeStringEqual(parsed.data.password, configuredPassword)) {
      return NextResponse.json({ error: "The password is not correct." }, { status: 401, headers: noStore });
    }

    const response = NextResponse.json({ authenticated: true }, { headers: noStore });
    response.cookies.set(ADMIN_COOKIE_NAME, createAdminCookieValue(), {
      httpOnly: true,
      secure: true,
      sameSite: "strict",
      path: "/",
      maxAge: ADMIN_COOKIE_MAX_AGE_SECONDS,
    });
    return response;
  } catch (error) {
    console.error("Admin login failed", error);
    return NextResponse.json({ error: "Admin login is unavailable. Try again later." }, { status: 500, headers: noStore });
  }
}
