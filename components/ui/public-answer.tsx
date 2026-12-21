import { MessageCircleReply } from "lucide-react";
import { OwnerMenu, ReportButton } from "@/components/forms/item-actions";

export type PublicAnswerProps = {
  id: string;
  body: string;
  author?: string;
  createdAt?: string;
  edited?: boolean;
};

export function PublicAnswer({ id, body, author, createdAt, edited = false }: PublicAnswerProps) {
  return (
    <section
      aria-label="Public answer"
      className="mt-4 rounded-[10px] border border-primary/20 bg-[#EEF5F1] p-4 sm:p-5"
    >
      <h3 className="flex items-center gap-2 text-base font-bold text-primary">
        <MessageCircleReply aria-hidden="true" size={18} />
        Public answer
      </h3>
      <p className="mt-2 whitespace-pre-wrap text-ink">{body}</p>
      {edited ? <p className="mt-2 text-xs font-bold uppercase tracking-wide text-muted">Edited</p> : null}
      {author || createdAt ? (
        <p className="mt-3 text-sm text-muted">
          {author ? <span>{author}</span> : null}
          {author && createdAt ? <span aria-hidden="true"> · </span> : null}
          {createdAt ? <time>{createdAt}</time> : null}
        </p>
      ) : null}
      <div className="mt-2 flex flex-wrap items-center gap-1 border-t border-primary/10 pt-2">
        <ReportButton targetType="answer" targetId={id} />
        <OwnerMenu targetType="answer" targetId={id} body={body} edited={edited} />
      </div>
    </section>
  );
}
