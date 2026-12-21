import { NextResponse } from "next/server";
import { z } from "zod";
import { createServiceSupabase } from "@/lib/server/supabase";
import { createDeleteToken, createUniqueDisplayName, hashToken } from "@/lib/server/security";
import { guardPublicWrite } from "@/lib/server/public-write-guard";
import { releaseSubmissionSlot } from "@/lib/server/submission-limit";
import { patchPublicItem } from "@/lib/server/public-item-edit";

const questionSchema = z.object({
  ppaId: z.string().uuid(),
  body: z.string().trim().min(20).max(800),
  turnstileToken: z.string().min(1),
  website: z.string().max(0).optional().default(""),
}).strict();

// PATCH edits a public question only when its private delete token matches.
export async function PATCH(request: Request) {
  return patchPublicItem(request, "question");
}

// This route is the public question write path; Zod, honeypot, Turnstile and the service role are enforced only on the server.
export async function POST(request: Request) {
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  const parsed = questionSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Check the question." }, { status: 400 });
  let reservationId: string | null = null;
  try {
    const supabase = createServiceSupabase();
    const ppa = await supabase.from("ppas").select("id,status").eq("id", parsed.data.ppaId).maybeSingle();
    if (ppa.error) throw ppa.error;
    if (!ppa.data || ppa.data.status !== "visible") return NextResponse.json({ error: "This PPA is not available." }, { status: 404 });
    const guard = await guardPublicWrite(request, parsed.data, { rateLimit: "qna", text: parsed.data.body, minLength: 20, maxLength: 800 });
    if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status });
    reservationId = guard.eventId;

    const deleteToken = createDeleteToken();
    const displayName = await createUniqueDisplayName(supabase);
    const { data, error } = await supabase.from("questions").insert({
      ppa_id: parsed.data.ppaId,
      body: parsed.data.body,
      status: "visible",
      report_count: 0,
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
      catch (releaseError) { console.error("Could not release question quota reservation", releaseError); }
    }
    console.error("Question insert failed", error);
    return NextResponse.json({ error: "We could not save the question. Try again." }, { status: 500 });
  }
}
