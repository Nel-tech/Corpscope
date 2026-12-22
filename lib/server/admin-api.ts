import { NextResponse } from "next/server";
import { hasAdminSession } from "@/lib/server/admin-auth";

export async function requireAdminApi(request: Request) {
  if (await hasAdminSession(request)) return null;
  return NextResponse.json(
    { error: "Admin access is required." },
    { status: 401, headers: { "Cache-Control": "no-store, max-age=0" } },
  );
}

export function adminJson(body: unknown, init?: ResponseInit) {
  const headers = new Headers(init?.headers);
  headers.set("Cache-Control", "no-store, max-age=0");
  headers.set("X-Robots-Tag", "noindex, nofollow");
  return NextResponse.json(body, { ...init, headers });
}
