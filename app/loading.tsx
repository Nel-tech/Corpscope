import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="container-shell py-10 sm:py-14" role="status" aria-label="Loading page">
      <span className="sr-only">Loading page content</span>
      <div className="max-w-3xl space-y-4">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-10 w-4/5 sm:h-12" />
        <Skeleton className="h-5 w-full max-w-2xl" />
        <Skeleton className="h-12 w-full max-w-2xl" />
      </div>
      <div className="mt-12 max-w-3xl space-y-4">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-28 w-full" />
      </div>
    </div>
  );
}
