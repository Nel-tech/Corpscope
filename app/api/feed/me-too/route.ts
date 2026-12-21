import { NextResponse } from "next/server";
import { z } from "zod";
import { guardPublicWrite } from "@/lib/server/public-write-guard";
import { createServiceSupabase } from "@/lib/server/supabase";
import { releaseSubmissionSlot } from "@/lib/server/submission-limit";

const meTooSchema = z.object({
  targetType: z.enum(["review", "issue"]),
  targetId: z.string().uuid(),
  turnstileToken: z.string().min(1),
  website: z.string().max(0).optional().default(""),
}).strict();

// Records a feed reaction using the database RPC and a server-generated visitor hash.
export async function POST(request: Request) {
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  const parsed = meTooSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Check the feed post." }, { status: 400 });

  let reservationId: string | null = null;
  const supabase = createServiceSupabase();
  try {
    const guard = await guardPublicWrite(request, parsed.data, { rateLimit: "reaction" });
    if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status });
    reservationId = guard.eventId;
    const { data, error } = await supabase.rpc("record_feed_me_too", {
      target_type: parsed.data.targetType,
      target_id: parsed.data.targetId,
      visitor_hash: guard.visitorHash,
    });
    if (error) throw error;
    const result = Array.isArray(data) ? data[0] : data;
    if (!result) {
      await releaseSubmissionSlot(supabase, reservationId);
      reservationId = null;
      return NextResponse.json({ error: "This feed post is not available." }, { status: 404 });
    }
    if (!result.accepted) {
      await releaseSubmissionSlot(supabase, reservationId);
      reservationId = null;
      return NextResponse.json({ error: "You have already added your support." }, { status: 409, headers: { "x-me-too-count": String(result.new_count) } });
    }
    reservationId = null;
    return NextResponse.json({ accepted: result.accepted, count: result.new_count });
  } catch (error) {
    if (reservationId) {
      try { await releaseSubmissionSlot(supabase, reservationId); }
      catch (releaseError) { console.error("Could not release reaction quota reservation", releaseError); }
    }
    console.error("Feed reaction failed", error);
    return NextResponse.json({ error: "We could not record your reaction. Try again." }, { status: 500 });
  }
}
