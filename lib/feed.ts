import "server-only";
import { Buffer } from "node:buffer";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

const feedSortSchema = z.enum(["all", "me-too"]);
const feedParamsSchema = z.object({
  state: z.string().trim().min(1).max(100).optional(),
  sort: feedSortSchema.default("all"),
  cursor: z.string().min(1).max(2048).optional(),
}).strict();

const feedEntrySchema = z.object({
  post_id: z.string().uuid(),
  post_type: z.enum(["review", "issue"]),
  created_at: z.string().datetime({ offset: true }),
  display_name: z.string(),
  ppa_id: z.string().uuid(),
  ppa_name: z.string(),
  state: z.string(),
  lga: z.string().nullable(),
  rating: z.number().int().min(1).max(5).nullable(),
  body: z.string(),
  tags: z.array(z.string()),
  me_too_count: z.number().int().nonnegative(),
  edited_at: z.string().datetime({ offset: true }).nullable(),
  issue_status: z.enum(["ongoing", "resolved"]).nullable(),
}).strict();

const baseCursorSchema = z.object({
  version: z.literal(1),
  state: z.string().min(1).max(100).nullable(),
  createdAt: z.string().datetime({ offset: true }),
  postId: z.string().uuid(),
  postType: z.enum(["review", "issue"]),
});

const feedCursorSchema = z.discriminatedUnion("sort", [
  baseCursorSchema.extend({ sort: z.literal("all") }).strict(),
  baseCursorSchema.extend({
    sort: z.literal("me-too"),
    meTooCount: z.number().int().nonnegative(),
  }).strict(),
]);

export type FeedSort = z.infer<typeof feedSortSchema>;
export type FeedParams = z.input<typeof feedParamsSchema>;
export type FeedEntry = z.infer<typeof feedEntrySchema>;
export type FeedPage = {
  entries: FeedEntry[];
  nextCursor: string | null;
};

export type FeedReadResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string };

function getPublicClient(): FeedReadResult<SupabaseClient> {
  const url = z.string().url().safeParse(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const key = z.string().min(1).safeParse(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  if (!url.success || !key.success) {
    return {
      ok: false,
      error: "The feed is not configured yet. Please try again later.",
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
  console.error("Public feed read failed:", error.message);
  return "We could not load the feed right now. Please try again.";
}

function encodeCursor(entry: FeedEntry, sort: FeedSort, state: string | undefined) {
  const cursor = {
    version: 1 as const,
    sort,
    state: state ?? null,
    createdAt: entry.created_at,
    postId: entry.post_id,
    postType: entry.post_type,
    ...(sort === "me-too" ? { meTooCount: entry.me_too_count } : {}),
  };
  return Buffer.from(JSON.stringify(cursor)).toString("base64url");
}

function decodeCursor(value: string) {
  const decoded = Buffer.from(value, "base64url");
  if (decoded.toString("base64url") !== value) return null;

  let payload: unknown;
  try {
    payload = JSON.parse(decoded.toString("utf8"));
  } catch {
    return null;
  }
  const parsed = feedCursorSchema.safeParse(payload);
  return parsed.success ? parsed.data : null;
}

function cursorFilter(cursor: z.infer<typeof feedCursorSchema>) {
  if (cursor.sort === "all") {
    return [
      `created_at.lt.${cursor.createdAt}`,
      `and(created_at.eq.${cursor.createdAt},post_id.lt.${cursor.postId})`,
      `and(created_at.eq.${cursor.createdAt},post_id.eq.${cursor.postId},post_type.lt.${cursor.postType})`,
    ].join(",");
  }

  return [
    `me_too_count.lt.${cursor.meTooCount}`,
    `and(me_too_count.eq.${cursor.meTooCount},created_at.lt.${cursor.createdAt})`,
    `and(me_too_count.eq.${cursor.meTooCount},created_at.eq.${cursor.createdAt},post_id.lt.${cursor.postId})`,
    `and(me_too_count.eq.${cursor.meTooCount},created_at.eq.${cursor.createdAt},post_id.eq.${cursor.postId},post_type.lt.${cursor.postType})`,
  ].join(",");
}

export async function getHomeFeed(params: FeedParams): Promise<FeedReadResult<FeedPage>> {
  const parsedParams = feedParamsSchema.safeParse(params);
  if (!parsedParams.success) {
    return { ok: false, error: "Feed filters are invalid. Please check the selected state and sort order." };
  }
  const { state, sort, cursor: cursorValue } = parsedParams.data;
  const cursor = cursorValue ? decodeCursor(cursorValue) : null;
  if (cursorValue && (!cursor || cursor.sort !== sort || cursor.state !== (state ?? null))) {
    return { ok: false, error: "The feed cursor is invalid or no longer matches these filters. Refresh the feed and try again." };
  }

  const client = getPublicClient();
  if (!client.ok) return client;

  let request = client.data
    .from("home_feed")
    .select("post_id,post_type,created_at,display_name,ppa_id,ppa_name,state,lga,rating,body,tags,me_too_count,edited_at,issue_status");
  if (state) request = request.eq("state", state);
  if (cursor) request = request.or(cursorFilter(cursor));

  if (sort === "all") {
    request = request
      .order("created_at", { ascending: false })
      .order("post_id", { ascending: false })
      .order("post_type", { ascending: false });
  } else {
    request = request
      .order("me_too_count", { ascending: false })
      .order("created_at", { ascending: false })
      .order("post_id", { ascending: false })
      .order("post_type", { ascending: false });
  }

  const { data, error } = await request.limit(21);
  if (error) return { ok: false, error: queryError(error) };

  const entries = z.array(feedEntrySchema).safeParse(data);
  if (!entries.success) {
    console.error("Public feed read returned invalid data:", entries.error.message);
    return { ok: false, error: "The feed returned unexpected data. Please try again later." };
  }

  const hasMore = entries.data.length > 20;
  const pageEntries = entries.data.slice(0, 20);
  const lastEntry = pageEntries.at(-1);
  return {
    ok: true,
    data: {
      entries: pageEntries,
      nextCursor: hasMore && lastEntry ? encodeCursor(lastEntry, sort, state) : null,
    },
  };
}

export async function listHomeFeedStates(): Promise<FeedReadResult<string[]>> {
  const client = getPublicClient();
  if (!client.ok) return client;

  const states = new Set<string>();
  const pageSize = 1000;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await client.data
      .from("ppas")
      .select("id,state")
      .eq("status", "visible")
      .order("state")
      .order("id")
      .range(offset, offset + pageSize - 1);
    if (error) return { ok: false, error: queryError(error) };

    const rows = z.array(z.object({
      state: z.string(),
      id: z.string().uuid(),
    }).strict()).safeParse(data);
    if (!rows.success) {
      console.error("Visible PPA state read returned invalid data:", rows.error.message);
      return { ok: false, error: "PPA states returned unexpected data. Please try again later." };
    }

    for (const row of rows.data) states.add(row.state);
    if (rows.data.length < pageSize) break;
  }

  return { ok: true, data: [...states].sort((left, right) => left.localeCompare(right)) };
}
