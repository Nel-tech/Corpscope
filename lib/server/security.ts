import "server-only";
import { createHash, randomBytes, randomInt } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

const DISPLAY_ADJECTIVES = ["Quiet", "Brave", "Sunny", "Gentle", "Calm", "Bright", "Kind", "Steady"];
const DISPLAY_NOUNS = ["Mango", "Kite", "River", "Palm", "Dove", "Cedar", "Drum", "Sparrow"];
const turnstileResultSchema = z.object({ success: z.boolean() }).passthrough();

export function normalizeText(value: string) {
  return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, " ");
}

export function getClientIp(request: Request) {
  const trustedProxyIp = request.headers.get("x-real-ip")?.trim();
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return trustedProxyIp || forwarded || "unknown";
}

export function hashIp(request: Request) {
  const salt = process.env.IP_HASH_SALT;
  if (!salt) throw new Error("IP_HASH_SALT is not configured");
  return createHash("sha256").update(`${salt}:${getClientIp(request)}`).digest("hex");
}

export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function createDeleteToken() {
  return randomBytes(24).toString("base64url");
}

export async function createUniqueDisplayName(supabase: SupabaseClient) {
  for (let attempt = 0; attempt < 8; attempt++) {
    const adjective = DISPLAY_ADJECTIVES[randomInt(DISPLAY_ADJECTIVES.length)];
    const noun = DISPLAY_NOUNS[randomInt(DISPLAY_NOUNS.length)];
    const suffix = randomBytes(5).toString("hex").toUpperCase();
    const displayName = `${adjective} ${noun} ${suffix}`;
    const [review, question, issue] = await Promise.all([
      supabase.from("reviews").select("id", { count: "exact", head: true }).eq("display_name", displayName),
      supabase.from("questions").select("id", { count: "exact", head: true }).eq("display_name", displayName),
      supabase.from("issues").select("id", { count: "exact", head: true }).eq("display_name", displayName),
    ]);
    if (review.error) throw review.error;
    if (question.error) throw question.error;
    if (issue.error) throw issue.error;
    if ((review.count ?? 0) === 0 && (question.count ?? 0) === 0 && (issue.count ?? 0) === 0) return displayName;
  }
  throw new Error("Could not generate an unused public display name");
}

const ADJECTIVES = ["Quiet", "Bright", "Gentle", "Steady", "Kind", "Brave", "Calm", "Lucky", "Clear", "Warm"];
const NOUNS = ["Mango", "River", "Aso", "Zebra", "Lantern", "Corn", "Palm", "Banjo", "Rain", "Tortoise"];

export function createDisplayName() {
  const random = randomBytes(3);
  const adjective = ADJECTIVES[random[0] % ADJECTIVES.length];
  const noun = NOUNS[random[1] % NOUNS.length];
  const suffix = (random[2] % 90 + 10).toString();
  return `${adjective} ${noun} ${suffix}`;
}

export async function verifyTurnstile(request: Request, token: string) {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) return { ok: false, error: "Submission protection is not configured." };
  const form = new FormData();
  form.append("secret", secret);
  form.append("response", token);
  form.append("remoteip", getClientIp(request));
  try {
    const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body: form,
    });
    if (!response.ok) return { ok: false, error: "Could not verify submission. Try again." };
    const result = turnstileResultSchema.safeParse(await response.json());
    if (!result.success) return { ok: false, error: "Could not verify submission. Try again." };
    return result.data.success
      ? { ok: true as const }
      : { ok: false as const, error: "Check the submission challenge and try again." };
  } catch (error) {
    console.error("Turnstile verification request failed", error);
    return { ok: false, error: "Could not verify submission. Check your connection and try again." };
  }
}

export function honeypotIsEmpty(value: string) {
  return value.trim().length === 0;
}