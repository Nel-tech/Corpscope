import { NextResponse } from "next/server";
import { z } from "zod";
import { guardPublicWrite } from "@/lib/server/public-write-guard";
import { createServiceSupabase } from "@/lib/server/supabase";
import { releaseSubmissionSlot } from "@/lib/server/submission-limit";

const reportSchema = z.object({
  targetType: z.enum(["review", "issue", "question", "answer", "ppa"]),
  targetId: z.string().uuid(),
  reason: z.enum(["spam", "personal_information", "abuse", "false_information", "other"]),
  turnstileToken: z.string().min(1),
  website: z.string().max(0).optional().default(""),
}).strict();

// Validates report input and delegates deduplication, counting, and auto-hide to an atomic service-role RPC.
export async function POST(request: Request) {
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  const parsed = reportSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Check the report target." }, { status: 400 });

  let reservationId: string | null = null;
  const supabase = createServiceSupabase();
  try {
    const guard = await guardPublicWrite(request, parsed.data, { rateLimit: "report" });
    if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status });
    reservationId = guard.eventId;
    const { data, error } = await supabase.rpc("record_public_report", {
      target_type: parsed.data.targetType,
      target_id: parsed.data.targetId,
      visitor_hash: guard.visitorHash,
      report_reason: parsed.data.reason,
    });
    if (error) throw error;

    const result = Array.isArray(data) ? data[0] : data;
    if (!result) {
      await releaseSubmissionSlot(supabase, reservationId);
      reservationId = null;
      return NextResponse.json({ error: "This item is not available." }, { status: 404 });
    }
    if (!result.accepted) {
      await releaseSubmissionSlot(supabase, reservationId);
      reservationId = null;
      return NextResponse.json({ error: "You have already reported this item." }, { status: 409 });
    }

    reservationId = null;
    return NextResponse.json({
      reported: true,
      reportCount: result.new_count,
      hidden: result.is_hidden,
    });
  } catch (error) {
    if (reservationId) {
      try { await releaseSubmissionSlot(supabase, reservationId); }
      catch (releaseError) { console.error("Could not release report quota reservation", releaseError); }
    }
    console.error("Report insert failed", error);
    return NextResponse.json({ error: "We could not record your report. Try again." }, { status: 500 });
  }
}
