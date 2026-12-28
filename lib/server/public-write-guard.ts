import "server-only";
import { validatePublicText } from "@/lib/server/content";
import { hashIp, honeypotIsEmpty, verifyTurnstile } from "@/lib/server/security";
import { claimSubmissionSlot } from "@/lib/server/submission-limit";
import type { SubmissionType } from "@/lib/server/submission-limit";
import { createServiceSupabase } from "@/lib/server/supabase";

type GuardOptionsBase = {
  rateLimit: SubmissionType;
  text?: string;
  minLength?: number;
  maxLength?: number;
  maxSentences?: number;
};
type GuardOptions = GuardOptionsBase & ({ reserveRateLimit: false } | { reserveRateLimit?: true });

type GuardPayload = {
  turnstileToken: string;
  website: string;
};

export type PublicWriteGuardResult =
  | { ok: true; visitorHash: string; eventId: string }
  | { ok: true; visitorHash: string; eventId: null }
  | { ok: false; status: number; error: string };

export function guardPublicWrite(
  request: Request,
  payload: GuardPayload,
  options: GuardOptionsBase & { reserveRateLimit: false },
): Promise<Extract<PublicWriteGuardResult, { ok: true; eventId: null } | { ok: false }>>;
export function guardPublicWrite(
  request: Request,
  payload: GuardPayload,
  options: GuardOptionsBase & { reserveRateLimit?: true },
): Promise<Extract<PublicWriteGuardResult, { ok: true; eventId: string } | { ok: false }>>;
export async function guardPublicWrite(
  request: Request,
  payload: GuardPayload,
  options: GuardOptions,
): Promise<PublicWriteGuardResult> {
  if (!honeypotIsEmpty(payload.website)) {
    return { ok: false, status: 400, error: "Submission blocked." };
  }

  if (options.text !== undefined) {
    const textError = validatePublicText(options.text, options);
    if (textError) return { ok: false, status: 400, error: textError };
  }

  const turnstile = await verifyTurnstile(request, payload.turnstileToken);
  if (!turnstile.ok) return { ok: false, status: 400, error: turnstile.error };

  const visitorHash = hashIp(request);
  if (options.reserveRateLimit === false) {
    return { ok: true, visitorHash, eventId: null };
  }
  const slot = await claimSubmissionSlot(createServiceSupabase(), visitorHash, options.rateLimit);
  if (!slot.accepted) {
    return { ok: false, status: 429, error: "You have reached the daily limit. Please try again tomorrow." };
  }

  return { ok: true, visitorHash, eventId: slot.eventId };
}
