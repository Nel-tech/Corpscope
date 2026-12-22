import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

export const ADMIN_COOKIE_NAME = "corpscope_admin";
export const ADMIN_COOKIE_MAX_AGE_SECONDS = 12 * 60 * 60;

type AdminSession = { exp: number; iat: number };

function cookieSecret() {
  const secret = process.env.ADMIN_COOKIE_SECRET;
  if (!secret || secret.length < 32) throw new Error("ADMIN_COOKIE_SECRET must contain at least 32 characters");
  return secret;
}

function sign(payload: string) {
  return createHmac("sha256", cookieSecret()).update(payload).digest("base64url");
}

export function constantTimeStringEqual(left: string, right: string) {
  const leftDigest = createHmac("sha256", "corpscope-admin-password-comparison").update(left).digest();
  const rightDigest = createHmac("sha256", "corpscope-admin-password-comparison").update(right).digest();
  return timingSafeEqual(leftDigest, rightDigest) && left.length === right.length;
}

export function createAdminCookieValue(now = Date.now()) {
  const payload = Buffer.from(JSON.stringify({
    iat: now,
    exp: now + ADMIN_COOKIE_MAX_AGE_SECONDS * 1000,
  } satisfies AdminSession)).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

export function verifyAdminCookieValue(value: string | undefined, now = Date.now()) {
  if (!value) return false;
  const [payload, signature, extra] = value.split(".");
  if (!payload || !signature || extra) return false;
  let actualSignature: Buffer;
  try {
    actualSignature = Buffer.from(signature, "base64url");
    const expectedSignature = Buffer.from(sign(payload), "base64url");
    if (actualSignature.length !== expectedSignature.length || !timingSafeEqual(actualSignature, expectedSignature)) return false;
    const session = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as Partial<AdminSession>;
    return Number.isSafeInteger(session.iat)
      && Number.isSafeInteger(session.exp)
      && Number(session.iat) <= now
      && Number(session.exp) > now
      && Number(session.exp) - Number(session.iat) <= ADMIN_COOKIE_MAX_AGE_SECONDS * 1000;
  } catch {
    return false;
  }
}

export async function hasAdminSession(request: Request) {
  const value = request.headers.get("cookie")
    ?.split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${ADMIN_COOKIE_NAME}=`))
    ?.slice(ADMIN_COOKIE_NAME.length + 1);
  return verifyAdminCookieValue(value);
}

export async function hasAdminPageSession() {
  const jar = await cookies();
  return verifyAdminCookieValue(jar.get(ADMIN_COOKIE_NAME)?.value);
}
