import { NextResponse } from "next/server";
import { z } from "zod";
import { createServiceSupabase } from "@/lib/server/supabase";
import { createDeleteToken, hashIp, hashToken, honeypotIsEmpty, verifyTurnstile } from "@/lib/server/security";

const answerSchema = z.object({
  questionId: z.string().uuid(),
  body: z.string().trim().min(20).max(800),
  batch: z.string().trim().regex(/^[0-9]{4}[A-C]$/).optional().or(z.literal("")),
  turnstileToken: z.string().min(1),
  website: z.string().max(0).optional().default(""),
}).strict();

// This route is the public answer write path; it validates the answer, checks its visible parent chain, and writes through the service role.
export async function POST(request: Request) {
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  const parsed = answerSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Check the answer." }, { status: 400 });
  if (!honeypotIsEmpty(parsed.data.website)) return NextResponse.json({ error: "Submission blocked." }, { status: 400 });
  if (/https?:\/\/|www\./i.test(parsed.data.body)) return NextResponse.json({ error: "Do not add links to an answer." }, { status: 400 });
  if (/\b(idiot|stupid|useless fool)\b/i.test(parsed.data.body)) return NextResponse.json({ error: "Remove insulting language and describe the issue calmly." }, { status: 400 });

  const turnstile = await verifyTurnstile(request, parsed.data.turnstileToken);
  if (!turnstile.ok) return NextResponse.json({ error: turnstile.error }, { status: 400 });

  try {
    const ipHash = hashIp(request);
    const supabase = createServiceSupabase();
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

    const [question, questions, answers] = await Promise.all([
      supabase.from("questions").select("id,status,ppa_id").eq("id", parsed.data.questionId).maybeSingle(),
      supabase.from("questions").select("id", { count: "exact", head: true }).eq("ip_hash", ipHash).gte("created_at", since),
      supabase.from("answers").select("id", { count: "exact", head: true }).eq("ip_hash", ipHash).gte("created_at", since),
    ]);
    if (question.error) throw question.error;
    if (!question.data || question.data.status !== "visible") return NextResponse.json({ error: "This question is not available." }, { status: 404 });
    const ppa = await supabase.from("ppas").select("id,status").eq("id", question.data.ppa_id).maybeSingle();
    if (ppa.error) throw ppa.error;
    if (!ppa.data || ppa.data.status !== "visible") return NextResponse.json({ error: "This PPA is not available." }, { status: 404 });
    if (questions.error) throw questions.error;
    if (answers.error) throw answers.error;
    if ((questions.count ?? 0) + (answers.count ?? 0) >= 10) {
      return NextResponse.json({ error: "You have reached the 10-question-and-answer limit for today." }, { status: 429 });
    }

    const deleteToken = createDeleteToken();
    const { data, error } = await supabase.from("answers").insert({
      question_id: parsed.data.questionId,
      body: parsed.data.body,
      batch: parsed.data.batch || null,
      status: "visible",
      report_count: 0,
      ip_hash: ipHash,
      delete_token_hash: hashToken(deleteToken),
    }).select("id").single();
    if (error) throw error;
    return NextResponse.json({ id: data.id, deleteToken }, { status: 201 });
  } catch (error) {
    console.error("Answer insert failed", error);
    return NextResponse.json({ error: "We could not save the answer. Try again." }, { status: 500 });
  }
}
