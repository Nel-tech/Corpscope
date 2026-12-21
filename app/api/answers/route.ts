import { NextResponse } from "next/server";
import { z } from "zod";
import { createServiceSupabase } from "@/lib/server/supabase";
import { createDeleteToken, hashToken } from "@/lib/server/security";
import { guardPublicWrite } from "@/lib/server/public-write-guard";
import { releaseSubmissionSlot } from "@/lib/server/submission-limit";
import { patchPublicItem } from "@/lib/server/public-item-edit";

const answerSchema = z.object({
  questionId: z.string().uuid(),
  body: z.string().trim().min(20).max(800),
  batch: z.string().trim().regex(/^[0-9]{4}[A-C]$/).optional().or(z.literal("")),
  turnstileToken: z.string().min(1),
  website: z.string().max(0).optional().default(""),
}).strict();

// PATCH edits a public answer only when its private delete token matches.
export async function PATCH(request: Request) {
  return patchPublicItem(request, "answer");
}

// This route is the public answer write path; it validates the answer, checks its visible parent chain, and writes through the service role.
export async function POST(request: Request) {
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  const parsed = answerSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Check the answer." }, { status: 400 });
  let reservationId: string | null = null;
  try {
    const supabase = createServiceSupabase();
    const question = await supabase.from("questions").select("id,status,ppa_id").eq("id", parsed.data.questionId).maybeSingle();
    if (question.error) throw question.error;
    if (!question.data || question.data.status !== "visible") return NextResponse.json({ error: "This question is not available." }, { status: 404 });
    const ppa = await supabase.from("ppas").select("id,status").eq("id", question.data.ppa_id).maybeSingle();
    if (ppa.error) throw ppa.error;
    if (!ppa.data || ppa.data.status !== "visible") return NextResponse.json({ error: "This PPA is not available." }, { status: 404 });
    const guard = await guardPublicWrite(request, parsed.data, { rateLimit: "qna", text: parsed.data.body, minLength: 20, maxLength: 800 });
    if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status });
    reservationId = guard.eventId;

    const deleteToken = createDeleteToken();
    const { data, error } = await supabase.from("answers").insert({
      question_id: parsed.data.questionId,
      body: parsed.data.body,
      batch: parsed.data.batch || null,
      status: "visible",
      report_count: 0,
      ip_hash: guard.visitorHash,
      delete_token_hash: hashToken(deleteToken),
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
      catch (releaseError) { console.error("Could not release answer quota reservation", releaseError); }
    }
    console.error("Answer insert failed", error);
    return NextResponse.json({ error: "We could not save the answer. Try again." }, { status: 500 });
  }
}
