import { NextResponse } from "next/server";
import { z } from "zod";
import { hashIp } from "@/lib/server/security";
import { createServiceSupabase } from "@/lib/server/supabase";

const reportSchema = z.object({
  targetType: z.enum(["review", "issue", "question", "answer"]),
  targetId: z.string().uuid(),
}).strict();

// Accepts one report per hashed visitor and hides a target after its third report.
export async function POST(request: Request) {
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  const parsed = reportSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Check the report target." }, { status: 400 });

  try {
    const supabase = createServiceSupabase();
    let target: { id: string; status: string } | null = null;
    switch (parsed.data.targetType) {
      case "review": {
        const result = await supabase.from("reviews").select("id,status").eq("id", parsed.data.targetId).maybeSingle();
        if (result.error) throw result.error;
        target = result.data;
        break;
      }
      case "issue": {
        const result = await supabase.from("issues").select("id,status").eq("id", parsed.data.targetId).maybeSingle();
        if (result.error) throw result.error;
        target = result.data;
        break;
      }
      case "question": {
        const result = await supabase.from("questions").select("id,status").eq("id", parsed.data.targetId).maybeSingle();
        if (result.error) throw result.error;
        target = result.data;
        break;
      }
      case "answer": {
        const result = await supabase.from("answers").select("id,status").eq("id", parsed.data.targetId).maybeSingle();
        if (result.error) throw result.error;
        target = result.data;
        break;
      }
    }
    if (!target || target.status !== "visible") return NextResponse.json({ error: "This item is not available." }, { status: 404 });

    const { error: insertError } = await supabase.from("reports").insert({
      target_type: parsed.data.targetType,
      target_id: parsed.data.targetId,
      ip_hash: hashIp(request),
    });
    if (insertError) {
      if (insertError.code === "23505") return NextResponse.json({ error: "You have already reported this item." }, { status: 409 });
      throw insertError;
    }

    const { count, error: countError } = await supabase.from("reports")
      .select("id", { count: "exact", head: true })
      .eq("target_type", parsed.data.targetType)
      .eq("target_id", parsed.data.targetId);
    if (countError) throw countError;
    const reportCount = count ?? 0;
    const update = { report_count: reportCount, ...(reportCount >= 3 ? { status: "hidden" } : {}) };
    let updateError;
    switch (parsed.data.targetType) {
      case "review": ({ error: updateError } = await supabase.from("reviews").update(update).eq("id", parsed.data.targetId));
        break;
      case "issue": ({ error: updateError } = await supabase.from("issues").update(update).eq("id", parsed.data.targetId));
        break;
      case "question": ({ error: updateError } = await supabase.from("questions").update(update).eq("id", parsed.data.targetId));
        break;
      case "answer": ({ error: updateError } = await supabase.from("answers").update(update).eq("id", parsed.data.targetId));
        break;
    }
    if (updateError) throw updateError;
    return NextResponse.json({ reported: true, reportCount, hidden: reportCount >= 3 });
  } catch (error) {
    console.error("Report insert failed", error);
    return NextResponse.json({ error: "We could not record your report. Try again." }, { status: 500 });
  }
}
