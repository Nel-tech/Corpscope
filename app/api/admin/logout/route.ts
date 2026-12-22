import { NextResponse } from "next/server";
import { ADMIN_COOKIE_NAME, hasAdminSession } from "@/lib/server/admin-auth";

const noStore = { "Cache-Control": "no-store, max-age=0" };

// Clears the admin cookie after verifying the current server-signed session.
export async function POST(request: Request) {
  if (!(await hasAdminSession(request))) {
    return NextResponse.json({ error: "Admin access is required." }, { status: 401, headers: noStore });
  }
  const response = NextResponse.json({ loggedOut: true }, { headers: noStore });
  response.cookies.set(ADMIN_COOKIE_NAME, "", {
    httpOnly: true,
    secure: true,
    sameSite: "strict",
    path: "/",
    maxAge: 0,
  });
  return response;
}
