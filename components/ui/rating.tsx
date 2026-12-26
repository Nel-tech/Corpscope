import { Star } from "lucide-react";

export function Rating({ value, label }: { value: number; label?: string }) {
  const rounded = Math.round(value);
  return (
    <div className="inline-flex items-center gap-1" role="img" aria-label={label ?? `${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          aria-hidden="true"
          size={18}
          strokeWidth={2}
          className={star <= rounded ? "fill-accent text-[#8A5B00]" : "fill-transparent text-[#8A7A61]"}
        />
      ))}
    </div>
  );
}
