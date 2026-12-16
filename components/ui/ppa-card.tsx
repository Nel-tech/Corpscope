import Link from "next/link";
import { MapPin, MessageSquareText } from "lucide-react";
import { Card } from "./card";
import { Rating } from "./rating";

export type PpaCardProps = {
  href: string;
  name: string;
  location?: string;
  averageRating?: number | null;
  reviewCount: number;
  topTags?: readonly string[];
};

export function PpaCard({
  href,
  name,
  location,
  averageRating,
  reviewCount,
  topTags = [],
}: PpaCardProps) {
  const shouldShowRating = reviewCount >= 3 && averageRating != null;

  return (
    <Card className="p-5 sm:p-6">
      <article aria-label={name}>
        <h2 className="text-xl font-bold">
          <Link
            href={href}
            className="rounded-sm text-ink underline-offset-4 hover:text-primary hover:underline"
          >
            {name}
          </Link>
        </h2>

        {location ? (
          <p className="mt-2 inline-flex items-center gap-2 text-sm text-muted">
            <MapPin aria-hidden="true" size={17} className="shrink-0" />
            {location}
          </p>
        ) : null}

        <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2">
          {shouldShowRating ? (
            <div className="inline-flex min-h-11 items-center gap-2" aria-label={`Average rating: ${averageRating} out of 5`}>
              <Rating value={averageRating} />
              <span className="font-bold tabular-nums">{averageRating.toFixed(1)}</span>
            </div>
          ) : null}
          <p className="inline-flex min-h-11 items-center gap-2 text-sm text-muted">
            <MessageSquareText aria-hidden="true" size={17} />
            <span>
              {reviewCount} {reviewCount === 1 ? "review" : "reviews"}
            </span>
          </p>
        </div>

        {topTags.length > 0 ? (
          <ul aria-label="Top tags" className="mt-3 flex flex-wrap gap-2">
            {topTags.slice(0, 3).map((tag) => (
              <li
                key={tag}
                className="inline-flex min-h-9 items-center rounded-full border border-border bg-canvas px-3 text-sm text-ink"
              >
                {tag}
              </li>
            ))}
          </ul>
        ) : null}
      </article>
    </Card>
  );
}
