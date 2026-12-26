"use client";

import { useEffect } from "react";
import { ErrorState } from "@/components/ui/error-state";
import { Button } from "@/components/ui/button";

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("Page rendering failed", error);
  }, [error]);

  return (
    <div className="container-shell py-12">
      <ErrorState
        title="This page could not load"
        description="Check your connection and try again. Your saved content has not been changed."
        action={<Button type="button" variant="secondary" onClick={reset}>Try again</Button>}
      />
    </div>
  );
}
