export function Skeleton({ className = "" }: { className?: string }) {
  return <div aria-hidden="true" className={`animate-pulse rounded-[8px] bg-[#E7E2D8] ${className}`} />;
}
