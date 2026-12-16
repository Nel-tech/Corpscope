import { NextResponse } from "next/server";
import { z } from "zod";
import { getHomeFeed } from "@/lib/feed";

const feedQuerySchema = z.object({
  state: z.string().trim().min(1).max(100).optional(),
  sort: z.enum(["all", "me-too"]).default("all"),
  cursor: z.string().min(1).max(2048).optional(),
}).strict();

// Reads the next public feed page with the same anon-role visibility rules as the home page.
export async function GET(request: Request) {
  const search = new URL(request.url).searchParams;
  const parsed = feedQuerySchema.safeParse({
    state: search.get("state") ?? undefined,
    sort: search.get("sort") ?? undefined,
    cursor: search.get("cursor") ?? undefined,
  });
  if (!parsed.success) {
    return NextResponse.json({ error: "Feed filters are invalid. Please check the selected state and sort order." }, { status: 400 });
  }
  const result = await getHomeFeed({
    ...parsed.data,
  });
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }
  return NextResponse.json(result.data);
}
