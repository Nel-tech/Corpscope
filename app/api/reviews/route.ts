import { NextResponse } from "next/server";
import { z } from "zod";
import { createServiceSupabase } from "@/lib/server/supabase";
import { createDeleteToken, createUniqueDisplayName, hashIp, hashToken, honeypotIsEmpty, verifyTurnstile } from "@/lib/server/security";
import { validatePublicText } from "@/lib/server/content";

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

// This review write route validates with Zod, protects submission, hashes the IP and token, and writes only through the server role.
export async function POST(request: Request) {
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  const parsed = reviewSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Check the form fields." }, { status: 400 });
  if (!honeypotIsEmpty(parsed.data.website)) return NextResponse.json({ error: "Submission blocked." }, { status: 400 });
  const textError = validatePublicText(parsed.data.body);
  if (textError) return NextResponse.json({ error: textError }, { status: 400 });

  const turnstile = await verifyTurnstile(request, parsed.data.turnstileToken);
  if (!turnstile.ok) return NextResponse.json({ error: turnstile.error }, { status: 400 });

  try {
    const ipHash = hashIp(request);
    const deleteToken = createDeleteToken();
    const supabase = createServiceSupabase();
    const displayName = await createUniqueDisplayName(supabase);

    const ppa = await supabase.from("ppas").select("id,status").eq("id", parsed.data.ppaId).maybeSingle();
    if (ppa.error) throw ppa.error;
    if (!ppa.data || ppa.data.status !== "visible") return NextResponse.json({ error: "This PPA is not available." }, { status: 404 });

    const { data, error } = await supabase.from("reviews").insert({
      ppa_id: parsed.data.ppaId,
      rating: parsed.data.rating,
      tags: parsed.data.tags,
      body: parsed.data.body,
      batch: parsed.data.batch || null,
      status: "visible",
      report_count: 0,
      ip_hash: ipHash,
      delete_token_hash: hashToken(deleteToken),
      display_name: displayName,
      me_too_count: 0,
    }).select("id").single();
    if (error) {
      if (error.code === "23505") return NextResponse.json({ error: "You have already reviewed this PPA." }, { status: 409 });
      throw error;
    }
    return NextResponse.json({ id: data.id, deleteToken }, { status: 201 });
  } catch (error) {
    console.error("Review insert failed", error);
    return NextResponse.json({ error: "We could not save your review. Try again." }, { status: 500 });
  }
}