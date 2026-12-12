import { EmptyState } from "@/components/ui/empty-state";

export default function StatesPage() {
  return (
    <div className="container-shell py-12">
      <h1 className="text-3xl font-bold">Browse by state</h1>
      <div className="mt-6">
        <EmptyState
          title="State browsing is coming next"
          description="This section will show PPAs by state and LGA."
        />
      </div>
    </div>
  );
}
