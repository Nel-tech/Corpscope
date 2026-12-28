import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

const databaseUrlSchema = z.string().url();
const anonKeySchema = z.string().min(1);

export type PpaRecord = {
  id: string;
  name: string;
  normalized_name: string;
  state: string;
  lga: string | null;
  town_area?: string | null;
  category: "school" | "bank" | "hospital" | "government" | "ngo" | "other";
};

export type ReviewRecord = {
  id: string;
  ppa_id: string;
  display_name: string;
  rating: number;
  tags: string[];
  body: string;
  batch: string | null;
  created_at: string;
  edited_at: string | null;
};

export type QuestionRecord = {
  id: string;
  ppa_id: string;
  display_name: string;
  body: string;
  created_at: string;
  edited_at: string | null;
};

export type AnswerRecord = {
  id: string;
  question_id: string;
  body: string;
  batch: string | null;
  created_at: string;
  edited_at: string | null;
};

export type IssueRecord = {
  id: string;
  ppa_id: string;
  display_name: string;
  body: string;
  category: "stipend" | "no_work" | "personal_errands" | "accommodation" | "safety" | "harassment" | "clearance" | "other";
  rating: number | null;
  me_too_count: number;
  issue_status: "ongoing" | "resolved";
  created_at: string;
  edited_at: string | null;
};

export type PpaDetailData = {
  ppa: PpaRecord;
  reviews: ReviewRecord[];
  questions: QuestionRecord[];
  answers: AnswerRecord[];
  issues: IssueRecord[];
};

export type ReadResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string };

function getPublicClient(): ReadResult<SupabaseClient> {
  const url = databaseUrlSchema.safeParse(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const key = anonKeySchema.safeParse(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  if (!url.success || !key.success) {
    return {
      ok: false,
      error: "PPA browsing is not configured yet. Please try again later.",
    };
  }
  return {
    ok: true,
    data: createClient(url.data, key.data, {
      auth: { persistSession: false, autoRefreshToken: false },
    }),
  };
}

function queryError(error: { message: string }) {
  console.error("Public Supabase read failed:", error.message);
  return "We could not load PPA information right now. Please try again.";
}

export async function searchVisiblePpas(query: string): Promise<ReadResult<PpaRecord[]>> {
  const client = getPublicClient();
  if (!client.ok) return client;
  const escaped = query.trim().replace(/[\\%_]/g, "\\$&");
  const { data, error } = await client.data
    .from("ppas")
    .select("id,name,normalized_name,state,lga,town_area,category")
    .eq("status", "visible")
    .ilike("name", `%${escaped}%`)
    .order("name")
    .limit(100);
  if (error) return { ok: false, error: queryError(error) };
  return { ok: true, data: data as PpaRecord[] };
}

export async function listVisiblePpas(): Promise<ReadResult<PpaRecord[]>> {
  const client = getPublicClient();
  if (!client.ok) return client;
  const { data, error } = await client.data
    .from("ppas")
    .select("id,name,normalized_name,state,lga,town_area,category")
    .eq("status", "visible")
    .order("name")
    .limit(500);
  if (error) return { ok: false, error: queryError(error) };
  return { ok: true, data: data as PpaRecord[] };
}

export async function listVisiblePpasInLocation(state: string, lga?: string): Promise<ReadResult<PpaRecord[]>> {
  const client = getPublicClient();
  if (!client.ok) return client;
  let request = client.data
    .from("ppas")
    .select("id,name,normalized_name,state,lga,town_area,category")
    .eq("status", "visible")
    .eq("state", state);
  if (lga) request = request.eq("lga", lga);
  const { data, error } = await request.order("name").limit(500);
  if (error) return { ok: false, error: queryError(error) };
  return { ok: true, data: data as PpaRecord[] };
}

export async function getVisiblePpa(id: string): Promise<ReadResult<PpaRecord | null>> {
  const client = getPublicClient();
  if (!client.ok) return client;
  const { data, error } = await client.data
    .from("ppas")
    .select("id,name,normalized_name,state,lga,town_area,category")
    .eq("id", id)
    .eq("status", "visible")
    .maybeSingle();
  if (error) return { ok: false, error: queryError(error) };
  return { ok: true, data: data as PpaRecord | null };
}

export async function getVisiblePpaDetail(id: string): Promise<ReadResult<PpaDetailData | null>> {
  const client = getPublicClient();
  if (!client.ok) return client;
  const { data: ppa, error: ppaError } = await client.data
    .from("ppas")
    .select("id,name,normalized_name,state,lga,town_area,category")
    .eq("id", id)
    .eq("status", "visible")
    .maybeSingle();
  if (ppaError) return { ok: false, error: queryError(ppaError) };
  if (!ppa) return { ok: true, data: null };

  const pageSize = 1000;
  const reviews: ReviewRecord[] = [];
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await client.data
      .from("reviews")
      .select("id,ppa_id,display_name,rating,tags,body,batch,created_at,edited_at")
      .eq("ppa_id", id)
      .eq("status", "visible")
      .order("id")
      .range(offset, offset + pageSize - 1);
    if (error) return { ok: false, error: queryError(error) };
    reviews.push(...(data as ReviewRecord[]));
    if (data.length < pageSize) break;
  }

  const questions: QuestionRecord[] = [];
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await client.data
      .from("questions")
      .select("id,ppa_id,display_name,body,created_at,edited_at")
      .eq("ppa_id", id)
      .eq("status", "visible")
      .order("id")
      .range(offset, offset + pageSize - 1);
    if (error) return { ok: false, error: queryError(error) };
    questions.push(...(data as QuestionRecord[]));
    if (data.length < pageSize) break;
  }

  const answers: AnswerRecord[] = [];
  if (questions.length > 0) {
    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await client.data
        .from("answers")
        .select("id,question_id,body,batch,created_at,edited_at")
        .in("question_id", questions.map((question) => question.id))
        .eq("status", "visible")
        .order("id")
        .range(offset, offset + pageSize - 1);
      if (error) return { ok: false, error: queryError(error) };
      answers.push(...(data as AnswerRecord[]));
      if (data.length < pageSize) break;
    }
  }

  const issues: IssueRecord[] = [];
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await client.data
      .from("issues")
      .select("id,ppa_id,display_name,body,category,rating,me_too_count,issue_status,created_at,edited_at")
      .eq("ppa_id", id)
      .eq("status", "visible")
      .order("me_too_count", { ascending: false })
      .order("created_at", { ascending: false })
      .order("id")
      .range(offset, offset + pageSize - 1);
    if (error) return { ok: false, error: queryError(error) };
    issues.push(...(data as IssueRecord[]));
    if (data.length < pageSize) break;
  }

  return { ok: true, data: { ppa: ppa as PpaRecord, reviews, questions, answers, issues } };
}
export type PpaSummary = PpaRecord & {
  reviewCount: number;
  averageRating: number | null;
  topTags: string[];
};

export async function summarizeVisiblePpas(ppas: PpaRecord[]): Promise<ReadResult<PpaSummary[]>> {
  if (ppas.length === 0) return { ok: true, data: [] };
  const client = getPublicClient();
  if (!client.ok) return client;

  const reviewRows: Array<{ id: string; ppa_id: string; rating: number; tags: string[] }> = [];
  const pageSize = 1000;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await client.data
      .from("reviews")
      .select("id,ppa_id,rating,tags")
      .order("id")
      .eq("status", "visible")
      .in("ppa_id", ppas.map((ppa) => ppa.id))
      .range(offset, offset + pageSize - 1);
    if (error) return { ok: false, error: queryError(error) };
    reviewRows.push(...data);
    if (data.length < pageSize) break;
  }

  const byPpa = new Map<string, typeof reviewRows>();
  for (const review of reviewRows) {
    const group = byPpa.get(review.ppa_id) ?? [];
    group.push(review);
    byPpa.set(review.ppa_id, group);
  }

  return {
    ok: true,
    data: ppas.map((ppa) => {
      const reviews = byPpa.get(ppa.id) ?? [];
      const tagCounts = new Map<string, number>();
      let ratingTotal = 0;
      for (const review of reviews) {
        ratingTotal += review.rating;
        for (const tag of review.tags ?? []) {
          tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
        }
      }
      const topTags = [...tagCounts.entries()]
        .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]))
        .slice(0, 3)
        .map(([tag]) => tag);
      return {
        ...ppa,
        reviewCount: reviews.length,
        averageRating: reviews.length > 0 ? ratingTotal / reviews.length : null,
        topTags,
      };
    }),
  };
}
