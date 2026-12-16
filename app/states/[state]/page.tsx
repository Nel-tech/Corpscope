import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { nigerianLocations } from "@/lib/locations";
import { routeSlugSchema, toRouteSlug } from "../../route-validation";

export default async function StatePage({ params }: { params: Promise<{ state: string }> }) {
  const parsed = routeSlugSchema.safeParse((await params).state);
  if (!parsed.success) notFound();
  const location = nigerianLocations.find((item) => toRouteSlug(item.state) === parsed.data);
  if (!location || toRouteSlug(location.state) !== parsed.data) notFound();
  const { state, lgas } = location;

  return (
    <div className="container-shell py-12">
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "States", href: "/states" }, { label: state }]} />
      <p className="mb-2 mt-5 text-sm font-bold uppercase tracking-[0.1em] text-primary">Browse by LGA</p>
      <h1 className="text-3xl font-bold sm:text-4xl">PPAs in {state}</h1>
      <p className="mt-3 text-muted">Choose an LGA to see its visible PPAs or add a missing place.</p>
      <div className="mt-7">
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {lgas.map((lga) => <li key={lga}><Link href={`/states/${parsed.data}/${toRouteSlug(lga)}`} className="flex min-h-14 items-center justify-between rounded-card border border-border bg-surface px-5 font-bold hover:border-primary hover:text-primary">{lga}<ArrowRight aria-hidden="true" size={18} /></Link></li>)}
        </ul>
      </div>
    </div>
  );
}