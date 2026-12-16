import { AddPpaForm } from "@/components/forms/add-ppa-form";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";

export default function AddPpaPage() {
  return (
    <div className="container-shell py-10 sm:py-12">
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Add PPA" }]} />
      <section className="mt-6 max-w-2xl rounded-card border border-border bg-surface p-5 sm:p-8">
        <AddPpaForm />
      </section>
    </div>
  );
}