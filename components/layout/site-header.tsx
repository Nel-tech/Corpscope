import Link from "next/link";
import { MapPin } from "lucide-react";

export function SiteHeader() {
  return (
    <header className="border-b border-border bg-surface">
      <div className="container-shell flex min-h-[72px] items-center justify-between gap-4">
        <Link href="/" className="flex flex-col py-2 text-ink" aria-label="Corpscope home">
          <span className="font-heading text-xl font-bold leading-tight">Corpscope</span>
          <span className="text-xs leading-tight text-muted">See the PPA before you resume.</span>
        </Link>
        <Link
          href="/states"
          className="inline-flex min-h-11 items-center gap-2 rounded-[10px] px-3 text-sm font-bold text-primary hover:bg-[#EEF5F1]"
        >
          <MapPin aria-hidden="true" size={18} />
          Browse states
        </Link>
      </div>
    </header>
  );
}
