import { notFound } from "next/navigation";
import { ErrorState } from "@/components/ui/error-state";
import { LocationFirstShare } from "@/components/forms/location-first-share";
import { getVisiblePpa } from "@/lib/supabase/public-read";
import { ppaIdSchema } from "../route-validation";

export const metadata = {
  title: "Share a PPA review | Corpscope",
  description: "Choose your location, find or add your PPA, and share a useful review.",
};

export default async function SharePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const rawPpa = params.ppa;
  const ppaParam = Array.isArray(rawPpa) ? rawPpa[0] : rawPpa;
  if (!ppaParam) return <div className="container-shell py-10 sm:py-12"><LocationFirstShare /></div>;
  const parsed = ppaIdSchema.safeParse(ppaParam);
  if (!parsed.success) notFound();
  const result = await getVisiblePpa(parsed.data);
  if (!result.ok) return <div className="container-shell py-12"><ErrorState title="PPA is unavailable" description={result.error} /></div>;
  if (!result.data) notFound();
  return (
    <div className="container-shell py-10 sm:py-12">
      <LocationFirstShare initialPpa={{
        id: result.data.id,
        name: result.data.name,
        state: result.data.state,
        lga: result.data.lga,
        category: result.data.category,
        town_area: result.data.town_area,
      }} />
    </div>
  );
}
