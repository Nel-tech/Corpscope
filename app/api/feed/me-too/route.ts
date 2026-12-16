import { NextResponse } from "next/server";
import { z } from "zod";
import { hashIp } from "@/lib/server/security";
import { createServiceSupabase } from "@/lib/server/supabase";

const meTooSchema = z.object({
  targetType: z.enum(["review", "issue"]),
  targetId: z.string().uuid(),
}).strict();

// Records a feed reaction using the database RPC and a server-generated visitor hash.
export async function POST(request: Request) {
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  const parsed = meTooSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Check the feed post." }, { status: 400 });

  try {
    const { data, error } = await createServiceSupabase().rpc("record_feed_me_too", {
      target_type: parsed.data.targetType,
      target_id: parsed.data.targetId,
      visitor_hash: hashIp(request),
    });
    if (error) throw error;
    const result = Array.isArray(data) ? data[0] : data;
    if (!result?.accepted) return NextResponse.json({ error: "This feed post is not available." }, { status: 404 });
    return NextResponse.json({ accepted: result.accepted, count: result.new_count });
  } catch (error) {
    console.error("Feed reaction failed", error);
    return NextResponse.json({ error: "We could not record your reaction. Try again." }, { status: 500 });
  }
}
