import { MapPin } from "lucide-react";
import { Card } from "./card";
import { EmptyState } from "./empty-state";
import { Rating } from "./rating";

export type PpaRatingBreakdownItem = {
  rating: 1 | 2 | 3 | 4 | 5;
  count: number;
};

export type PpaTagSummary = {
  name: string;
  count: number;
};

export type PpaDetailOverviewProps = {
  name: string;
  state: string;
  lga: string | null;
  townArea?: string | null;
  category: string;
  reviewCount: number;
  averageRating: number | null;
  ratingBreakdown: readonly PpaRatingBreakdownItem[];
  tags: readonly PpaTagSummary[];
};

export function PpaDetailOverview({
  name,
  state,
  lga,
  townArea,
  category,
  reviewCount,
  averageRating,
  ratingBreakdown,
  tags,
}: PpaDetailOverviewProps) {
  const location = [townArea, lga, state].filter(Boolean).join(", ");

  return (
    <section aria-labelledby="ppa-detail-heading" className="space-y-5">
      <header>
        <p className="mb-2 text-sm font-bold uppercase tracking-[0.1em] text-primary">
          {category}
        </p>
        <h1 id="ppa-detail-heading" className="text-3xl font-bold sm:text-4xl">
          {name}
        </h1>
        <p className="mt-3 inline-flex items-center gap-2 text-muted">
          <MapPin aria-hidden="true" size={18} className="shrink-0" />
          {location}
        </p>
      </header>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="p-5 sm:p-6">
          <h2 className="text-xl font-bold">Review breakdown</h2>
          {reviewCount > 0 && averageRating !== null ? (
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Rating value={averageRating} />
              <p>
                <span className="font-bold tabular-nums">{averageRating.toFixed(1)}</span>
                <span className="text-muted"> out of 5 · {reviewCount} {reviewCount === 1 ? "review" : "reviews"}</span>
              </p>
            </div>
          ) : (
            <p className="mt-3 text-muted">The average appears after 3 reviews. {reviewCount > 0 ? `${reviewCount} ${reviewCount === 1 ? "review" : "reviews"} so far.` : "No reviews yet."}</p>
          )}

          {reviewCount > 0 ? (
            <ol aria-label="Ratings by star count" className="mt-5 space-y-2">
              {[5, 4, 3, 2, 1].map((rating) => {
                const count =
                  ratingBreakdown.find((item) => item.rating === rating)?.count ?? 0;
                const percentage = Math.min(100, Math.max(0, (count / reviewCount) * 100));

                return (
                  <li
                    key={rating}
                    className="grid grid-cols-[3.5rem_minmax(0,1fr)_2rem] items-center gap-3 text-sm"
                  >
                    <span>{rating} {rating === 1 ? "star" : "stars"}</span>
                    <div
                      role="meter"
                      aria-label={`${rating} star ratings`}
                      aria-valuemin={0}
                      aria-valuemax={reviewCount}
                      aria-valuenow={count}
                      className="h-2 overflow-hidden rounded-full bg-[#E3DFD6]"
                    >
                      <div
                        className="h-full rounded-full bg-accent"
                        style={{ width: `${percentage}%` }}
                      />
                    </div>
                    <span className="text-right tabular-nums text-muted">{count}</span>
                  </li>
                );
              })}
            </ol>
          ) : null}
        </Card>

        <Card className="p-5 sm:p-6">
          <h2 className="text-xl font-bold">Common tags</h2>
          {tags.length > 0 ? (
            <ul aria-label="Common review tags" className="mt-4 flex flex-wrap gap-2">
              {tags.map((tag) => (
                <li
                  key={tag.name}
                  className="inline-flex min-h-9 items-center gap-2 rounded-full border border-border bg-canvas px-3 text-sm text-ink"
                >
                  <span>{tag.name}</span>
                  <span className="tabular-nums text-muted" aria-label={`${tag.count} mentions`}>
                    {tag.count}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-4">
              <EmptyState
                title="No tags yet"
                description="Tags will appear here as people share reviews."
              />
            </div>
          )}
        </Card>
      </div>
    </section>
  );
}
