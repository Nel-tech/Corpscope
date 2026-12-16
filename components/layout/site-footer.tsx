const takedownEmail = process.env.NEXT_PUBLIC_TAKEDOWN_EMAIL?.trim();

export function SiteFooter() {
  return (
    <footer className="border-t border-border bg-surface">
      <div className="container-shell flex flex-col gap-3 py-8 text-sm text-muted sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-heading text-base font-bold text-ink">Corpscope</p>
          <p className="mt-1">See the PPA before you resume. Reviews are personal opinions, not guarantees.</p>
        </div>
        {takedownEmail ? (
          <a className="min-h-11 inline-flex items-center font-bold text-primary underline decoration-2 underline-offset-4" href={`mailto:${takedownEmail}`}>
            PPA dispute or takedown
          </a>
        ) : (
          <p className="min-h-11 inline-flex items-center font-bold text-muted">PPA dispute or takedown contact is not configured.</p>
        )}
      </div>
    </footer>
  );
}
