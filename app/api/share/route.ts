import { NextResponse } from "next/server";
import { z } from "zod";
import { findSimilarPpas } from "@/lib/ppa-matching";
import { findLgaLocation, findStateLocation } from "@/lib/locations";
import { guardPublicWrite } from "@/lib/server/public-write-guard";
import { createDeleteToken, createUniqueDisplayName, hashToken, normalizeText } from "@/lib/server/security";
import { createServiceSupabase } from "@/lib/server/supabase";
import { validatePublicText } from "@/lib/server/content";

const categories = ["school", "bank", "hospital", "government", "ngo", "other"] as const;
const allowedTags = z.enum(["stipend paid", "work assigned", "good welfare", "accommodation", "CDS-friendly", "hostile staff", "no work"]);
const shareSchema = z.object({
  ppaId: z.string().uuid().optional(),
  newPpa: z.object({
    name: z.string().trim().min(3).max(160),
    state: z.string().trim().min(2).max(80),
    lga: z.string().trim().min(2).max(80).optional().or(z.literal("")),
    category: z.enum(categories),
    townArea: z.string().trim().max(120).optional().default(""),
  }).strict().optional(),
  confirmNewPpa: z.boolean().default(false),
  rating: z.number().int().min(1).max(5),
  tags: z.array(allowedTags).max(7).default([]),
  body: z.string().trim().min(50).max(1200),
  batch: z.string().trim().regex(/^[0-9]{4}[A-C]$/).optional().or(z.literal("")),
  turnstileToken: z.string().min(1),
  website: z.string().max(0).optional().default(""),
}).strict().refine((value) => Boolean(value.ppaId) !== Boolean(value.newPpa), {
  message: "Choose an existing PPA or add a new one.",
});

const responseSchema = z.object({
  accepted: z.boolean(),
  reason: z.string(),
  ppa_id: z.string().uuid().nullable(),
  review_id: z.string().uuid().nullable(),
  created_ppa: z.boolean(),
});

// Validates the complete share, checks near-duplicates, and delegates both writes and quotas to one atomic service-role RPC.
export async function POST(request: Request) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const parsed = shareSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Check the form fields." }, { status: 400 });
  }

  const input = parsed.data;
  const stateLocation = input.newPpa ? findStateLocation(input.newPpa.state) : undefined;
  const location = input.newPpa
    ? input.newPpa.lga
      ? findLgaLocation(input.newPpa.state, input.newPpa.lga)
      : stateLocation ? { state: stateLocation.state, lga: null } : undefined
    : null;
  if (input.newPpa && !location) {
    return NextResponse.json({ error: "Choose a valid Nigerian state and an LGA in that state." }, { status: 400 });
  }
  if (input.newPpa) {
    const nameError = validatePublicText(input.newPpa.name, { minLength: 3, maxLength: 160 });
    if (nameError) return NextResponse.json({ error: nameError }, { status: 400 });
  }

  const guard = await guardPublicWrite(request, input, {
    rateLimit: "share",
    reserveRateLimit: false,
    text: input.body,
    minLength: 50,
    maxLength: 1200,
    maxSentences: 3,
  });
  if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status });

  try {
    const supabase = createServiceSupabase();
    if (input.newPpa && location) {
      let query = supabase.from("ppas")
        .select("id,name,state,lga,category,town_area")
        .eq("status", "visible")
        .eq("state", location.state);
      if (location.lga !== null) query = query.eq("lga", location.lga);
      const { data, error } = await query.order("name").limit(500);
      if (error) throw error;
      const normalizedName = normalizeText(input.newPpa.name);
      const exact = (data ?? []).find((ppa) => normalizeText(ppa.name) === normalizedName);
      if (exact) {
        return NextResponse.json({
          error: "This PPA is already listed. Choose it from the suggestions instead.",
          code: "duplicate",
          matches: [exact],
        }, { status: 409 });
      }
      const matches = findSimilarPpas(input.newPpa.name, data ?? []);
      if (matches.length > 0 && !input.confirmNewPpa) {
        return NextResponse.json({
          error: "A similar PPA is already listed. Choose it, or confirm that this is a different PPA.",
          code: "near_duplicate",
          matches,
        }, { status: 409 });
      }
    }

    const deleteToken = createDeleteToken();
    const displayName = await createUniqueDisplayName(supabase);
    const { data, error } = await supabase.rpc("create_public_review_with_ppa", {
      selected_ppa_id: input.ppaId ?? null,
      new_ppa_name: input.newPpa?.name ?? null,
      new_ppa_normalized_name: input.newPpa ? normalizeText(input.newPpa.name) : null,
      new_ppa_state: location?.state ?? null,
      new_ppa_lga: location?.lga ?? null,
      new_ppa_town_area: input.newPpa?.townArea || null,
      new_ppa_category: input.newPpa?.category ?? null,
      confirm_new_ppa: input.confirmNewPpa,
      review_rating: input.rating,
      review_tags: input.tags,
      review_body: input.body,
      review_batch: input.batch || null,
      visitor_hash: guard.visitorHash,
      token_hash: hashToken(deleteToken),
      review_display_name: displayName,
    });
    if (error) {
      if (error.code === "23505") {
        return NextResponse.json({ error: "You have already reviewed this PPA or the PPA was added by someone else." }, { status: 409 });
      }
      throw error;
    }

    const result = responseSchema.safeParse(Array.isArray(data) ? data[0] : data);
    if (!result.success) throw new Error("Combined share function returned an invalid response");
    if (!result.data.accepted) {
      if (result.data.reason === "share_limit" || result.data.reason === "ppa_limit") {
        return NextResponse.json({ error: "You have reached the daily limit. Please try again tomorrow." }, { status: 429 });
      }
      if (result.data.reason === "duplicate") {
        return NextResponse.json({ error: "This PPA is already listed. Choose it from the suggestions instead.", code: "duplicate" }, { status: 409 });
      }
            if (result.data.reason === "town_required") {
        return NextResponse.json({ error: "Add the town or area so people can tell this one apart.", code: "town_required" }, { status: 400 });
      }
            if (result.data.reason === "town_required") {
        return NextResponse.json({ error: "Add the town or area so people can tell this one apart.", code: "town_required" }, { status: 400 });
      }
      if (result.data.reason === "unavailable") {
        return NextResponse.json({ error: "This PPA is not available." }, { status: 404 });
      }
      throw new Error(`Combined share function rejected the request: ${result.data.reason}`);
    }
    if (!result.data.ppa_id || !result.data.review_id) throw new Error("Combined share function omitted generated identifiers");
    return NextResponse.json({
      ppaId: result.data.ppa_id,
      id: result.data.review_id,
      deleteToken,
      createdPpa: result.data.created_ppa,
    }, { status: 201 });
  } catch (error) {
    console.error("Combined PPA and review submission failed", error);
    return NextResponse.json({ error: "We could not save your review. Nothing was posted. Try again." }, { status: 500 });
  }
}
