import type { ReactNode } from "react";
import { AlertTriangle } from "lucide-react";
import { Card } from "./card";

export type ErrorStateProps = {
  title: string;
  description: string;
  action?: ReactNode;
};

export function ErrorState({ title, description, action }: ErrorStateProps) {
  return (
    <Card className="border-danger/30 p-6 text-center sm:p-8" role="alert">
      <div className="mx-auto flex size-11 items-center justify-center rounded-full bg-[#FCE9E7] text-danger">
        <AlertTriangle aria-hidden="true" size={22} />
      </div>
      <h2 className="mt-4 text-xl font-bold">{title}</h2>
      <p className="mx-auto mt-2 max-w-md text-muted">{description}</p>
      {action ? <div className="mt-5">{action}</div> : null}
    </Card>
  );
}
