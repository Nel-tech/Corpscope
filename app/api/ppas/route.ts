import { NextResponse } from "next/server";
import { z } from "zod";
import { createServiceSupabase } from "@/lib/server/supabase";
import { normalizeText } from "@/lib/server/security";
import { findLgaLocation, findStateLocation } from "@/lib/locations";
import { guardPublicWrite } from "@/lib/server/public-write-guard";
import { releaseSubmissionSlot } from "@/lib/server/submission-limit";

const categorySchema = z.enum(["school", "bank", "hospital", "government", "ngo", "other"]);

const addPpaSchema = z.object({
  name: z.string().trim().min(3).max(160),
  state: z.string().trim().min(2).max(80),
  lga: z.string().trim().min(2).max(80).optional().or(z.literal("")),
  townArea: z.string().trim().max(120).optional().default(""),
  category: categorySchema,
  turnstileToken: z.string().min(1),
  website: z.string().max(0).optional().default(""),
}).strict();

function distance(a: string, b: string) {
  const previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      current[j] = previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1);
      current[j] = Math.min(current[j], current[j - 1] + 1, previous[j] + 1);
    }
    for (let j = 0; j < b.length + 1; j++) previous[j] = current[j];
  }
  return previous[b.length];
}

// This route is the only API write path for PPAs. It validates input and uses the service role only on the server.
export async function POST(request: Request) {
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  const parsed = addPpaSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Check the form fields." }, { status: 400 });
  const stateLocation = findStateLocation(parsed.data.state);
  const location = parsed.data.lga
    ? findLgaLocation(parsed.data.state, parsed.data.lga)
    : stateLocation ? { state: stateLocation.state, lga: null } : undefined;
  if (!location) return NextResponse.json({ error: "Choose a valid Nigerian state and an LGA within that state." }, { status: 400 });

  let reservationId: string | null = null;
  try {
    const supabase = createServiceSupabase();
    const normalizedName = normalizeText(parsed.data.name);
    let exactQuery = supabase.from("ppas").select("id,name,state,lga,town_area,category,status")
      .eq("normalized_name", normalizedName).eq("state", location.state);
    exactQuery = location.lga === null ? exactQuery.is("lga", null) : exactQuery.eq("lga", location.lga);
    const exact = await exactQuery.maybeSingle();
    if (exact.error) throw exact.error;
    if (exact.data) return NextResponse.json({ error: "This PPA is already listed." , ppa: exact.data }, { status: 409 });

    const guard = await guardPublicWrite(request, parsed.data, {
      rateLimit: "ppa",
      text: parsed.data.name,
      minLength: 3,
      maxLength: 160,
    });
    if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status });
    reservationId = guard.eventId;
    const { data, error } = await supabase.from("ppas").insert({
      name: parsed.data.name,
      normalized_name: normalizedName,
      state: location.state,
      lga: location.lga,
      town_area: parsed.data.townArea || null,
      category: parsed.data.category,
      status: "visible",
    }).select("id,name,state,lga,town_area,category").single();
    if (error) {
      await releaseSubmissionSlot(supabase, reservationId);
      reservationId = null;
      throw error;
    }
    reservationId = null;
    return NextResponse.json({ ppa: data }, { status: 201 });
  } catch (error) {
    if (reservationId) {
      try { await releaseSubmissionSlot(createServiceSupabase(), reservationId); }
      catch (releaseError) { console.error("Could not release PPA quota reservation", releaseError); }
    }
    console.error("PPA insert failed", error);
    return NextResponse.json({ error: "We could not add the PPA. Try again." }, { status: 500 });
  }
}

// Public fuzzy-match lookup for the add-PPA flow. It reads through the server and never exposes the service key.
export async function GET(request: Request) {
  const url = new URL(request.url);
  const query = z.string().trim().min(2).max(100).safeParse(url.searchParams.get("q") ?? "");
  if (!query.success) return NextResponse.json({ matches: [] });
  try {
    const supabase = createServiceSupabase();
    const { data, error } = await supabase.from("ppas").select("id,name,state,lga,town_area,category").eq("status", "visible").limit(1000);
    if (error) throw error;
    const needle = normalizeText(query.data);
    const matches = (data ?? []).map((ppa) => {
      const candidate = normalizeText(ppa.name);
      const maxLength = Math.max(needle.length, candidate.length, 1);
      const similarity = 1 - distance(needle, candidate) / maxLength;
      return { ...ppa, similarity };
    }).filter((match) => match.similarity >= 0.42).sort((a, b) => b.similarity - a.similarity).slice(0, 5);
    return NextResponse.json({ matches });
  } catch (error) {
    console.error("PPA fuzzy lookup failed", error);
    return NextResponse.json({ error: "Could not check for similar PPAs." }, { status: 500 });
  }
}