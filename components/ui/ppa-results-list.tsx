import { EmptyState } from "./empty-state";
import { PpaCard, type PpaCardProps } from "./ppa-card";
import Link from "next/link";

export type PpaResultsListProps = {
  results: readonly PpaCardProps[];
  query?: string;
  title?: string;
};

export function PpaResultsList({
  results,
  query,
  title = "Search results",
}: PpaResultsListProps) {
  if (results.length === 0) {
    return (
      <section aria-label={title}>
        <EmptyState
          title={query ? `No results for “${query}”` : "No PPAs found"}
          description="Try another PPA name, state, or LGA."
          action={<Link href="/ppa/add" className="inline-flex min-h-11 items-center rounded-[10px] bg-primary px-4 font-bold text-white hover:bg-[#084B30]">Add a missing PPA</Link>}
        />
      </section>
    );
  }

  return (
    <section aria-labelledby="ppa-results-heading">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="ppa-results-heading" className="text-2xl font-bold">
          {title}
        </h2>
        <p className="text-sm text-muted" aria-live="polite">
          {results.length} {results.length === 1 ? "PPA" : "PPAs"} found
        </p>
      </div>
      <ul className="space-y-4">
        {results.map((result) => (
          <li key={result.href}>
            <PpaCard {...result} />
          </li>
        ))}
      </ul>
    </section>
  );
}
