import { NextResponse } from "next/server";
import { z } from "zod";
import { createDeleteToken, createUniqueDisplayName, hashToken } from "@/lib/server/security";
import { createServiceSupabase } from "@/lib/server/supabase";
import { guardPublicWrite } from "@/lib/server/public-write-guard";
import { releaseSubmissionSlot } from "@/lib/server/submission-limit";
import { patchPublicItem } from "@/lib/server/public-item-edit";

const allowedTags = z.enum(["stipend paid", "work assigned", "good welfare", "accommodation", "CDS-friendly", "hostile staff", "no work"]);
const issueCategory = z.enum([
  "stipend",
  "no_work",
  "personal_errands",
  "accommodation",
  "safety",
  "harassment",
  "clearance",
  "other",
]);

const issueSchema = z.object({
  ppaId: z.string().uuid(),
  body: z.string().trim().min(50).max(1200),
  category: issueCategory,
  rating: z.number().int().min(1).max(5).optional(),
  tags: z.array(allowedTags).max(7).default([]),
  turnstileToken: z.string().min(1),
  website: z.string().max(0).optional().default(""),
}).strict();

// PATCH edits an issue or marks it resolved after validating its private delete token.
export async function PATCH(request: Request) {
  return patchPublicItem(request, "issue");
}

// Validates and protects issue submissions before writing through the service role.
export async function POST(request: Request) {
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  const parsed = issueSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Check the form fields." }, { status: 400 });
  let reservationId: string | null = null;
  try {
    const supabase = createServiceSupabase();
    const ppa = await supabase.from("ppas").select("id,status").eq("id", parsed.data.ppaId).maybeSingle();
    if (ppa.error) throw ppa.error;
    if (!ppa.data || ppa.data.status !== "visible") return NextResponse.json({ error: "This PPA is not available." }, { status: 404 });

    const guard = await guardPublicWrite(request, parsed.data, {
      rateLimit: "share", text: parsed.data.body, minLength: 50, maxLength: 1200, maxSentences: 3,
    });
    if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status });
    reservationId = guard.eventId;
    const deleteToken = createDeleteToken();
    const displayName = await createUniqueDisplayName(supabase);
    const { data, error } = await supabase.from("issues").insert({
      ppa_id: parsed.data.ppaId,
      body: parsed.data.body,
      category: parsed.data.category,
      rating: parsed.data.rating ?? null,
      tags: parsed.data.tags,
      status: "visible",
      report_count: 0,
      me_too_count: 0,
      ip_hash: guard.visitorHash,
      delete_token_hash: hashToken(deleteToken),
      display_name: displayName,
    }).select("id").single();
    if (error) {
      await releaseSubmissionSlot(supabase, reservationId);
      reservationId = null;
      throw error;
    }
    reservationId = null;
    return NextResponse.json({ id: data.id, deleteToken }, { status: 201 });
  } catch (error) {
    if (reservationId) {
      try { await releaseSubmissionSlot(createServiceSupabase(), reservationId); }
      catch (releaseError) { console.error("Could not release issue quota reservation", releaseError); }
    }
    console.error("Issue insert failed", error);
    return NextResponse.json({ error: "We could not save your issue. Try again." }, { status: 500 });
  }
}
