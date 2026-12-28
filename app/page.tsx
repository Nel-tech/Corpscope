import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { z } from "zod";
import { QuickShare } from "@/components/forms/quick-share";
import { FeedList } from "@/components/feed/feed-list";
import { ErrorState } from "@/components/ui/error-state";
import { PpaResultsList } from "@/components/ui/ppa-results-list";
import { PpaSearchForm } from "@/components/ui/ppa-search-form";
import { getHomeFeed } from "@/lib/feed";
import { nigerianLocations } from "@/lib/locations";
import { searchVisiblePpas, summarizeVisiblePpas } from "@/lib/supabase/public-read";
import { searchParamsSchema } from "./route-validation";

const feedFilterSchema = z.object({
  state: z.string().trim().min(1).max(100).optional(),
  sort: z.enum(["newest", "me-too"]).optional().default("newest"),
  cursor: z.string().max(512).optional(),
});

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const rawParams = await searchParams;
  const parsedSearch = searchParamsSchema.safeParse({ q: rawParams.q });
  const parsedFilters = feedFilterSchema.safeParse({
    state: rawParams.state,
    sort: rawParams.sort,
    cursor: rawParams.cursor,
  });

  const filters = parsedFilters.success ? parsedFilters.data : { state: undefined, sort: "newest" as const, cursor: undefined };
  const invalidSearch = rawParams.q !== undefined && !parsedSearch.success;
  const query = parsedSearch.success ? parsedSearch.data.q ?? "" : "";
  const hasQuery = query.length > 0;
  const [ppaResult, feedResult] = await Promise.all([
    hasQuery ? searchVisiblePpas(query) : Promise.resolve(null),
    getHomeFeed({
      state: filters.state,
      sort: filters.sort === "me-too" ? "me-too" : "all",
      cursor: filters.cursor,
    }),
  ]);
  const summaryResult = ppaResult?.ok ? await summarizeVisiblePpas(ppaResult.data) : null;
  const feed = feedResult.ok ? feedResult.data : null;
  const selectedState = filters.state ?? "";
  const selectedSort = filters.sort;
  const hasCursor = Boolean(filters.cursor);
  const hasActiveFeedFilters = Boolean(selectedState) || selectedSort !== "newest";
  return (
    <div className="container-shell py-10 sm:py-14">
      <section className="max-w-3xl">
        <p className="mb-3 text-sm font-bold uppercase tracking-[0.12em] text-primary">NYSC PPA reviews</p>
        <h1 className="text-4xl font-bold sm:text-5xl">Find a PPA you can prepare for.</h1>
        <p className="mt-5 max-w-2xl text-lg leading-7 text-muted">
          Read what corps members experienced, or share what happened at your place of primary assignment.
        </p>
        <div className="mt-7">
          <PpaSearchForm query={query} />
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
          <Link href="/states" className="inline-flex min-h-11 items-center gap-2 font-bold text-primary underline-offset-4 hover:underline">
            Browse PPAs by state <ArrowRight aria-hidden="true" size={18} />
          </Link>
          <Link href="/ppa/add" className="inline-flex min-h-11 items-center font-bold text-primary underline-offset-4 hover:underline">
            Add a PPA that is missing
          </Link>
          <Link href="/share" className="inline-flex min-h-11 items-center justify-center rounded-[10px] bg-primary px-4 font-bold text-white hover:bg-[#084B30]">
            Share your take
          </Link>
          <QuickShare issueOnly />
        </div>
      </section>

      {invalidSearch ? (
        <div className="mt-6 max-w-3xl"><ErrorState title="Check your search" description="Enter one search phrase, up to 100 characters long." /></div>
      ) : null}

      {hasQuery ? (
        <section className="mt-10 max-w-3xl" aria-label="PPA search results">
          {!parsedSearch.success ? (
            <ErrorState title="Check your search" description="Enter one search phrase, up to 100 characters long." />
          ) : !ppaResult?.ok ? (
            <ErrorState
              title="Search is unavailable"
              description={ppaResult?.error ?? "We could not load search results."}
              action={<Link href={`/?q=${encodeURIComponent(query)}`} className="inline-flex min-h-11 items-center rounded-[10px] border border-border px-4 font-bold text-primary hover:bg-[#EEF5F1]">Try search again</Link>}
            />
          ) : !summaryResult?.ok ? (
            <ErrorState
              title="Search is unavailable"
              description={summaryResult?.error ?? "We could not load search results."}
              action={<Link href={`/?q=${encodeURIComponent(query)}`} className="inline-flex min-h-11 items-center rounded-[10px] border border-border px-4 font-bold text-primary hover:bg-[#EEF5F1]">Try search again</Link>}
            />
          ) : (
            <PpaResultsList
              title="Search results"
              query={query}
              results={summaryResult.data.map((ppa) => ({
                href: `/ppa/${ppa.id}`,
                name: ppa.name,
                location: [ppa.lga, ppa.state].filter(Boolean).join(", "),
                averageRating: ppa.averageRating,
                reviewCount: ppa.reviewCount,
                topTags: ppa.topTags,
              }))}
            />
          )}
        </section>
      ) : null}

      <section className="mt-12 max-w-3xl" aria-labelledby="home-feed-title">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-bold uppercase tracking-[0.1em] text-primary">Corps members are sharing</p>
            <h2 id="home-feed-title" className="mt-2 text-3xl font-bold">Latest PPA experiences</h2>
          </div>
        </div>

        <form method="get" action="/" className="mt-6 grid gap-3 rounded-card border border-border bg-surface p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          {query ? <input type="hidden" name="q" value={query} /> : null}
          <div>
            <label htmlFor="feed-state" className="mb-1 block text-sm font-bold">My state</label>
            <select id="feed-state" name="state" defaultValue={selectedState} className="min-h-11 w-full rounded-[10px] border border-border bg-surface px-3">
              <option value="">All states</option>
              {nigerianLocations.map(({ state }) => <option key={state} value={state}>{state}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="feed-sort" className="mb-1 block text-sm font-bold">Sort feed</label>
            <select id="feed-sort" name="sort" defaultValue={selectedSort} className="min-h-11 w-full rounded-[10px] border border-border bg-surface px-3">
              <option value="newest">All — newest first</option>
              <option value="me-too">Most me-too</option>
            </select>
          </div>
          <button type="submit" className="min-h-11 rounded-[10px] bg-primary px-4 font-bold text-white hover:bg-[#084B30]">Apply filters</button>
        </form>

        {!feedResult.ok ? (
          <div className="mt-5"><ErrorState title="Feed is unavailable" description={feedResult.error} action={<Link href="/" className="inline-flex min-h-11 items-center rounded-[10px] border border-border px-4 font-bold text-primary hover:bg-[#EEF5F1]">Reload feed</Link>} /></div>
        ) : (
          <>
            {feedResult.data.entries.length > 0 && feedResult.data.entries.length < 20 && !hasCursor ? (
              <div className="mt-6 rounded-card border border-primary/30 bg-[#EEF5F1] p-5">
                <p className="font-bold text-primary">Be the first to share your PPA experience</p>
                <div className="mt-3"><Link href="/share" className="inline-flex min-h-11 items-center rounded-[10px] bg-primary px-4 font-bold text-white hover:bg-[#084B30]">Share your experience</Link></div>
              </div>
            ) : null}
            <FeedList
              initialEntries={feedResult.data.entries}
              initialCursor={feedResult.data.nextCursor}
              state={selectedState || undefined}
              sort={selectedSort === "me-too" ? "me-too" : "all"}
              hasActiveFilters={hasActiveFeedFilters}
            />
          </>
        )}
      </section>
    </div>
  );
}
