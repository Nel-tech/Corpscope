import { Search } from "lucide-react";

export default function HomePage() {
  return (
    <div className="container-shell py-12 sm:py-16">
      <section className="max-w-2xl">
        <p className="mb-3 text-sm font-bold uppercase tracking-[0.12em] text-primary">NYSC PPA reviews</p>
        <h1 className="text-4xl font-bold sm:text-5xl">Find a PPA you can prepare for.</h1>
        <p className="mt-5 max-w-xl text-lg leading-7 text-muted">
          Search real experiences, ask corps members questions, and share what happened at your place of primary assignment.
        </p>
        <div className="mt-8 flex max-w-xl items-center rounded-[12px] border border-border bg-surface p-2">
          <Search aria-hidden="true" className="ml-2 shrink-0 text-muted" size={20} />
          <input
            aria-label="Search PPAs"
            className="min-h-11 w-full border-0 bg-transparent px-3 outline-none"
            placeholder="Search by PPA name"
            disabled
          />
        </div>
        <p className="mt-3 text-sm text-muted">Search and browse are being prepared next.</p>
      </section>
    </div>
  );
}
