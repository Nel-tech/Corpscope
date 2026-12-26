import { notFound } from "next/navigation";
import Link from "next/link";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { ErrorState } from "@/components/ui/error-state";
import { ReviewForm } from "@/components/forms/review-form";
import { getVisiblePpaDetail } from "@/lib/supabase/public-read";
import { ppaIdSchema } from "../../../route-validation";

export default async function ReviewPage({ params }: { params: Promise<{ id: string }> }) {
  const parsed = ppaIdSchema.safeParse((await params).id);
  if (!parsed.success) notFound();
  const result = await getVisiblePpaDetail(parsed.data);
  if (!result.ok) return <div className="container-shell py-12"><ErrorState title="Review form unavailable" description={result.error} action={<Link href={`/ppa/${parsed.data}`} className="inline-flex min-h-11 items-center rounded-[10px] border border-border px-4 font-bold text-primary hover:bg-[#EEF5F1]">Return to this PPA</Link>} /></div>;
  if (!result.data) notFound();

  return (
    <div className="container-shell py-10 sm:py-12">
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "States", href: "/states" }, { label: result.data.ppa.name, href: `/ppa/${parsed.data}` }, { label: "Write review" }]} />
      <section className="mt-6 max-w-2xl rounded-card border border-border bg-surface p-5 sm:p-8">
        <ReviewForm ppaId={parsed.data} ppaName={result.data.ppa.name} />
      </section>
    </div>
  );
}