import { MessageCircleReply } from "lucide-react";

export type PublicAnswerProps = {
  body: string;
  author?: string;
  createdAt?: string;
};

export function PublicAnswer({ body, author, createdAt }: PublicAnswerProps) {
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
      {author || createdAt ? (
        <p className="mt-3 text-sm text-muted">
          {author ? <span>{author}</span> : null}
          {author && createdAt ? <span aria-hidden="true"> · </span> : null}
          {createdAt ? <time>{createdAt}</time> : null}
        </p>
      ) : null}
    </section>
  );
}
