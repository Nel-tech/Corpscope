import { NextResponse } from "next/server";
import { z } from "zod";
import { createServiceSupabase } from "@/lib/server/supabase";
import { createDeleteToken, createUniqueDisplayName, hashToken } from "@/lib/server/security";
import { guardPublicWrite } from "@/lib/server/public-write-guard";
import { releaseSubmissionSlot } from "@/lib/server/submission-limit";
import { patchPublicItem } from "@/lib/server/public-item-edit";

const allowedTags = z.enum(["stipend paid", "work assigned", "good welfare", "accommodation", "CDS-friendly", "hostile staff", "no work"]);

const reviewSchema = z.object({
  ppaId: z.string().uuid(),
  rating: z.number().int().min(1).max(5),
  tags: z.array(allowedTags).max(7).default([]),
  body: z.string().trim().min(50).max(1200),
  batch: z.string().trim().regex(/^[0-9]{4}[A-C]$/).optional().or(z.literal("")),
  turnstileToken: z.string().min(1),
  website: z.string().max(0).optional().default(""),
}).strict();

// PATCH edits a public review only when its private delete token matches.
export async function PATCH(request: Request) {
  return patchPublicItem(request, "review");
}

// This review write route validates with Zod, protects submission, hashes the IP and token, and writes only through the server role.
export async function POST(request: Request) {
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  const parsed = reviewSchema.safeParse(body);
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

    const { data, error } = await supabase.from("reviews").insert({
      ppa_id: parsed.data.ppaId,
      rating: parsed.data.rating,
      tags: parsed.data.tags,
      body: parsed.data.body,
      batch: parsed.data.batch || null,
      status: "visible",
      report_count: 0,
      ip_hash: guard.visitorHash,
      delete_token_hash: hashToken(deleteToken),
      display_name: displayName,
      me_too_count: 0,
    }).select("id").single();
    if (error) {
      await releaseSubmissionSlot(supabase, reservationId);
      reservationId = null;
      if (error.code === "23505") return NextResponse.json({ error: "You have already reviewed this PPA." }, { status: 409 });
      throw error;
    }
    reservationId = null;
    return NextResponse.json({ id: data.id, deleteToken }, { status: 201 });
  } catch (error) {
    if (reservationId) {
      try { await releaseSubmissionSlot(createServiceSupabase(), reservationId); }
      catch (releaseError) { console.error("Could not release review quota reservation", releaseError); }
    }
    console.error("Review insert failed", error);
    return NextResponse.json({ error: "We could not save your review. Try again." }, { status: 500 });
  }
}