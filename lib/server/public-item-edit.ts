import { NextResponse } from "next/server";
import { z } from "zod";
import { guardPublicWrite } from "@/lib/server/public-write-guard";
import { hashToken } from "@/lib/server/security";
import { createServiceSupabase } from "@/lib/server/supabase";
import { releaseSubmissionSlot } from "@/lib/server/submission-limit";

const commonFields = {
  targetId: z.string().uuid(),
  deleteToken: z.string().min(32).max(128),
  turnstileToken: z.string().min(1),
  website: z.string().max(0).optional().default(""),
};
const tagsSchema = z.array(z.enum([
  "stipend paid", "work assigned", "good welfare", "accommodation", "CDS-friendly", "hostile staff", "no work",
])).max(7);
const schemas = {
  review: z.object({ ...commonFields, body: z.string().trim().min(50).max(1200), rating: z.number().int().min(1).max(5).optional(), tags: tagsSchema.optional(), batch: z.string().trim().regex(/^[0-9]{4}[A-C]$/).optional().or(z.literal("")) }).strict(),
  issue: z.object({
    ...commonFields,
    action: z.enum(["edit", "resolve"]),
    body: z.string().trim().min(50).max(1200).optional(),
    category: z.enum(["stipend", "no_work", "personal_errands", "accommodation", "safety", "harassment", "clearance", "other"]).optional(),
    rating: z.number().int().min(1).max(5).nullable().optional(),
    tags: tagsSchema.optional(),
  }).strict().refine((value) => value.action === "resolve" || Boolean(value.body), "Add the updated issue text."),
  question: z.object({ ...commonFields, body: z.string().trim().min(20).max(800) }).strict(),
  answer: z.object({ ...commonFields, body: z.string().trim().min(20).max(800), batch: z.string().trim().regex(/^[0-9]{4}[A-C]$/).optional().or(z.literal("")) }).strict(),
};

type EditableType = keyof typeof schemas;

export async function patchPublicItem(request: Request, targetType: EditableType) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const parsed = schemas[targetType].safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Check the edit." }, { status: 400 });
  }
  const input = parsed.data;
  const text = "body" in input ? input.body : undefined;
  let reservationId: string | null = null;
  try {
    const guard = await guardPublicWrite(request, input, {
      rateLimit: "edit",
      text,
      minLength: targetType === "review" || targetType === "issue" ? 50 : 20,
      maxLength: targetType === "review" || targetType === "issue" ? 1200 : 800,
      maxSentences: targetType === "review" || targetType === "issue" ? 3 : undefined,
    });
    if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status });
    reservationId = guard.eventId;

    const changes: Record<string, unknown> = {};
    if (targetType === "issue" && "action" in input && input.action === "resolve") {
      changes.issue_status = "resolved";
    } else {
      if ("body" in input && input.body !== undefined) changes.body = input.body;
      if ("rating" in input && input.rating !== undefined) changes.rating = input.rating;
      if ("tags" in input && input.tags !== undefined) changes.tags = input.tags;
      if ("batch" in input && input.batch !== undefined) changes.batch = input.batch;
      if ("category" in input && input.category !== undefined) changes.category = input.category;
    }

    const { data, error } = await createServiceSupabase().rpc("edit_public_item", {
      target_type: targetType,
      target_id: input.targetId,
      token_hash: hashToken(input.deleteToken),
      changes,
    });
    if (error) throw error;
    if (data !== true) {
      await releaseSubmissionSlot(createServiceSupabase(), reservationId);
      reservationId = null;
      return NextResponse.json({ error: "This item or edit token is not valid." }, { status: 404 });
    }
    reservationId = null;
    return NextResponse.json({ edited: true });
  } catch (error) {
    if (reservationId) {
      try { await releaseSubmissionSlot(createServiceSupabase(), reservationId); }
      catch (releaseError) { console.error("Could not release edit quota reservation", releaseError); }
    }
    console.error(`Public ${targetType} edit failed`, error);
    return NextResponse.json({ error: "We could not save this edit. Try again." }, { status: 500 });
  }
}
