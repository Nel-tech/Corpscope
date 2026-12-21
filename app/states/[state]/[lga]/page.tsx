import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { ErrorState } from "@/components/ui/error-state";
import { PpaResultsList } from "@/components/ui/ppa-results-list";
import { nigerianLocations } from "@/lib/locations";
import { listVisiblePpas, summarizeVisiblePpas } from "@/lib/supabase/public-read";
import { routeSlugSchema, toRouteSlug } from "../../../route-validation";

export default async function LgaPage({ params }: { params: Promise<{ state: string; lga: string }> }) {
  const route = await params;
  const stateSlug = routeSlugSchema.safeParse(route.state);
  const lgaSlug = routeSlugSchema.safeParse(route.lga);
  if (!stateSlug.success || !lgaSlug.success) notFound();
  const stateLocation = nigerianLocations.find((item) => toRouteSlug(item.state) === stateSlug.data);
  const lga = stateLocation?.lgas.find((item) => toRouteSlug(item) === lgaSlug.data);
  if (!stateLocation || !lga) notFound();
  const state = stateLocation.state;
  const result = await listVisiblePpas();
  if (!result.ok) return <div className="container-shell py-12"><ErrorState title="PPAs are unavailable" description={result.error} /></div>;
  const ppas = result.data.filter((ppa) => ppa.state === state && ppa.lga === lga);
  const summaries = await summarizeVisiblePpas(ppas);
  if (!summaries.ok) return <div className="container-shell py-12"><ErrorState title="PPAs are unavailable" description={summaries.error} /></div>;

  return (
    <div className="container-shell py-12">
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "States", href: "/states" }, { label: state, href: `/states/${stateSlug.data}` }, { label: lga }]} />
      <section className="mt-5 max-w-3xl">
        <p className="mb-2 text-sm font-bold uppercase tracking-[0.1em] text-primary">{state}</p>
        <h1 className="text-3xl font-bold sm:text-4xl">PPAs in {lga}</h1>
        <p className="mt-3 text-muted">Visible places of primary assignment in this LGA.</p>
        <div className="mt-7"><PpaResultsList title="Places of primary assignment" results={summaries.data.map((ppa) => ({ href: `/ppa/${ppa.id}`, name: ppa.name, location: [ppa.lga, ppa.state].filter(Boolean).join(", "), averageRating: ppa.averageRating, reviewCount: ppa.reviewCount, topTags: ppa.topTags }))} /></div>
      </section>
    </div>
  );
}