export function SiteFooter() {
  return (
    <footer className="border-t border-border bg-surface">
      <div className="container-shell flex flex-col gap-3 py-8 text-sm text-muted sm:flex-row sm:items-center sm:justify-between">
        <p>Reviews are personal opinions, not guarantees.</p>
        <a className="min-h-11 inline-flex items-center font-bold text-primary underline decoration-2 underline-offset-4" href="mailto:takedown@ppacheck.ng">
          PPA dispute or takedown
        </a>
      </div>
    </footer>
  );
}
