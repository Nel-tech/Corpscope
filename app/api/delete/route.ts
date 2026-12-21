import { NextResponse } from "next/server";
import { z } from "zod";
import { hashToken } from "@/lib/server/security";
import { createServiceSupabase } from "@/lib/server/supabase";
import { guardPublicWrite } from "@/lib/server/public-write-guard";
import { releaseSubmissionSlot } from "@/lib/server/submission-limit";

const deleteSchema = z.object({
  targetType: z.enum(["review", "issue", "question", "answer"]),
  targetId: z.string().uuid(),
  deleteToken: z.string().min(32).max(128),
  turnstileToken: z.string().min(1),
  website: z.string().max(0).optional().default(""),
}).strict();

// Deletes an item only through the service role after the private token is validated by its stored hash.
export async function POST(request: Request) {
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  const parsed = deleteSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Check the item and delete token." }, { status: 400 });

  let reservationId: string | null = null;
  const supabase = createServiceSupabase();
  try {
    const guard = await guardPublicWrite(request, parsed.data, { rateLimit: "delete" });
    if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status });
    reservationId = guard.eventId;
    const { data, error } = await supabase.rpc("delete_public_item", {
      target_type: parsed.data.targetType,
      target_id: parsed.data.targetId,
      token_hash: hashToken(parsed.data.deleteToken),
    });
    if (error) throw error;
    if (data !== true) {
      await releaseSubmissionSlot(supabase, reservationId);
      reservationId = null;
      return NextResponse.json({ error: "This item or delete token is not valid." }, { status: 404 });
    }
    reservationId = null;
    return NextResponse.json({ deleted: true });
  } catch (error) {
    if (reservationId) {
      try { await releaseSubmissionSlot(supabase, reservationId); }
      catch (releaseError) { console.error("Could not release delete quota reservation", releaseError); }
    }
    console.error("Public item delete failed", error);
    return NextResponse.json({ error: "We could not delete this item. Try again." }, { status: 500 });
  }
}
