import { NextResponse } from "next/server";
import { z } from "zod";
import { validatePublicText } from "@/lib/server/content";
import { createDeleteToken, createUniqueDisplayName, hashIp, hashToken, honeypotIsEmpty, verifyTurnstile } from "@/lib/server/security";
import { createServiceSupabase } from "@/lib/server/supabase";

const allowedTags = z.enum(["stipend paid", "work assigned", "good welfare", "accommodation", "CDS-friendly", "hostile staff", "no work"]);
const issueCategory = z.enum([
  "stipend",
  "no_work",
  "personal_errands",
  "accommodation",
  "safety",
  "harassment",
  "clearance",
  "other",
]);

const issueSchema = z.object({
  ppaId: z.string().uuid(),
  body: z.string().trim().min(50).max(1200),
  category: issueCategory,
  rating: z.number().int().min(1).max(5).optional(),
  tags: z.array(allowedTags).max(7).default([]),
  turnstileToken: z.string().min(1),
  website: z.string().max(0).optional().default(""),
}).strict();

// Validates and protects issue submissions before writing through the service role.
export async function POST(request: Request) {
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  const parsed = issueSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Check the form fields." }, { status: 400 });
  if (!honeypotIsEmpty(parsed.data.website)) return NextResponse.json({ error: "Submission blocked." }, { status: 400 });
  const textError = validatePublicText(parsed.data.body);
  if (textError) return NextResponse.json({ error: textError }, { status: 400 });

  const turnstile = await verifyTurnstile(request, parsed.data.turnstileToken);
  if (!turnstile.ok) return NextResponse.json({ error: turnstile.error }, { status: 400 });

  try {
    const supabase = createServiceSupabase();
    const ipHash = hashIp(request);
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const [ppa, issues] = await Promise.all([
      supabase.from("ppas").select("id,status").eq("id", parsed.data.ppaId).maybeSingle(),
      supabase.from("issues").select("id", { count: "exact", head: true }).eq("ip_hash", ipHash).gte("created_at", since),
    ]);
    if (ppa.error) throw ppa.error;
    if (!ppa.data || ppa.data.status !== "visible") return NextResponse.json({ error: "This PPA is not available." }, { status: 404 });
    if (issues.error) throw issues.error;
    if ((issues.count ?? 0) >= 3) return NextResponse.json({ error: "You have reached the 3-issue limit for today." }, { status: 429 });

    const deleteToken = createDeleteToken();
    const displayName = await createUniqueDisplayName(supabase);
    const { data, error } = await supabase.from("issues").insert({
      ppa_id: parsed.data.ppaId,
      body: parsed.data.body,
      category: parsed.data.category,
      rating: parsed.data.rating ?? null,
      tags: parsed.data.tags,
      status: "visible",
      report_count: 0,
      me_too_count: 0,
      ip_hash: ipHash,
      delete_token_hash: hashToken(deleteToken),
      display_name: displayName,
    }).select("id").single();
    if (error) throw error;
    return NextResponse.json({ id: data.id, deleteToken }, { status: 201 });
  } catch (error) {
    console.error("Issue insert failed", error);
    return NextResponse.json({ error: "We could not save your issue. Try again." }, { status: 500 });
  }
}
