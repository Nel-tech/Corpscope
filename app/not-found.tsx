import Link from "next/link";

export default function NotFound() {
  return (
    <div className="container-shell py-16 sm:py-24">
      <section className="max-w-xl rounded-card border border-border bg-surface p-6 sm:p-8">
        <p className="text-sm font-bold uppercase tracking-[0.1em] text-primary">Page not found</p>
        <h1 className="mt-3 text-3xl font-bold">We could not find that page.</h1>
        <p className="mt-3 text-muted">The link may be old, or the PPA may no longer be visible.</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/" className="inline-flex min-h-11 items-center rounded-[10px] bg-primary px-4 font-bold text-white hover:bg-[#084B30]">Go to search</Link>
          <Link href="/states" className="inline-flex min-h-11 items-center rounded-[10px] border border-border px-4 font-bold text-primary hover:bg-[#EEF5F1]">Browse states</Link>
        </div>
      </section>
    </div>
  );
}
