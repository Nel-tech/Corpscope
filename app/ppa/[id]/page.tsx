import { notFound } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { ErrorState } from "@/components/ui/error-state";
import { PpaDetailOverview } from "@/components/ui/ppa-detail-overview";
import { PpaDetailTabs } from "@/components/ui/ppa-detail-tabs";
import { getVisiblePpaDetail, getVisiblePpa } from "@/lib/supabase/public-read";
import { createPpaMetadata } from "@/lib/metadata";
import { ppaIdSchema, toRouteSlug } from "../../route-validation";

function displayDate(value: string) {
  return new Intl.DateTimeFormat("en-NG", { dateStyle: "medium" }).format(new Date(value));
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const parsed = ppaIdSchema.safeParse((await params).id);
  if (!parsed.success) return { title: "PPA experiences | Corpscope" };
  const result = await getVisiblePpa(parsed.data);
  if (!result.ok || !result.data) return { title: "PPA experiences | Corpscope" };
  return createPpaMetadata(result.data);
}

export default async function PpaPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const parsed = ppaIdSchema.safeParse((await params).id);
  if (!parsed.success) notFound();
  const result = await getVisiblePpaDetail(parsed.data);
  if (!result.ok) return <div className="container-shell py-12"><ErrorState title="PPA details are unavailable" description={result.error} action={<Link href={`/ppa/${parsed.data}`} className="inline-flex min-h-11 items-center rounded-[10px] border border-border px-4 font-bold text-primary hover:bg-[#EEF5F1]">Try again</Link>} /></div>;
  if (!result.data) notFound();

  const { ppa, reviews, questions, answers, issues } = result.data;
  const thankYou = (await searchParams).review === "thanks";
  const ratingCounts = new Map<number, number>();
  const tagCounts = new Map<string, number>();
  let ratingTotal = 0;
  for (const review of reviews) {
    ratingTotal += review.rating;
    ratingCounts.set(review.rating, (ratingCounts.get(review.rating) ?? 0) + 1);
    for (const tag of review.tags) tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
  }
  const average = reviews.length >= 3 ? ratingTotal / reviews.length : null;
  const ratingBreakdown = [5, 4, 3, 2, 1].map((rating) => ({ rating: rating as 1 | 2 | 3 | 4 | 5, count: ratingCounts.get(rating) ?? 0 }));
  const tags = [...tagCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 8).map(([name, count]) => ({ name, count }));
  const answersByQuestion = new Map<string, typeof answers>();
  for (const answer of answers) {
    const group = answersByQuestion.get(answer.question_id) ?? [];
    group.push(answer);
    answersByQuestion.set(answer.question_id, group);
  }

  return (
    <div className="container-shell py-10 sm:py-12">
      <Breadcrumbs items={[
        { label: "Home", href: "/" },
        { label: "States", href: "/states" },
        { label: ppa.state, href: `/states/${toRouteSlug(ppa.state)}` },
        ...(ppa.lga ? [{ label: ppa.lga, href: `/states/${toRouteSlug(ppa.state)}/${toRouteSlug(ppa.lga)}` }] : []),
        { label: ppa.name },
      ]} />
      {thankYou ? (
        <div className="mt-6 rounded-card border border-primary/30 bg-[#EEF5F1] p-5" role="status">
          <h2 className="text-xl font-bold text-primary">Thank you for sharing.</h2>
          <p className="mt-2 text-muted">Your review is now visible. Keep this browser open to remove it yourself later.</p>
        </div>
      ) : null}
      <div className="mt-6"><PpaDetailOverview name={ppa.name} state={ppa.state} lga={ppa.lga} townArea={ppa.town_area} category={ppa.category} reviewCount={reviews.length} averageRating={average} ratingBreakdown={ratingBreakdown} tags={tags} /></div>
      <div className="mt-5">
        <a href={`/ppa/${ppa.id}/review`} className="inline-flex min-h-11 items-center justify-center rounded-[10px] bg-primary px-4 font-bold text-white hover:bg-[#084B30]">Write a review</a>
      </div>
      <div className="mt-8">
        <PpaDetailTabs
          ppaId={parsed.data}
          reviews={reviews.map((review) => ({ id: review.id, author: review.display_name, createdAt: displayDate(review.created_at), rating: review.rating, body: review.body, tags: review.tags, edited: Boolean(review.edited_at) }))}
          questions={questions.map((question) => ({ id: question.id, author: question.display_name, createdAt: displayDate(question.created_at), body: question.body, edited: Boolean(question.edited_at), answers: (answersByQuestion.get(question.id) ?? []).map((answer) => ({ id: answer.id, body: answer.body, author: answer.batch ? `Anonymous · ${answer.batch}` : "Anonymous corps member", createdAt: displayDate(answer.created_at), isPublic: true, edited: Boolean(answer.edited_at) })) }))}
          issues={issues.map((issue) => ({
            id: issue.id,
            author: issue.display_name,
            createdAt: displayDate(issue.created_at),
            body: issue.body,
            category: issue.category,
            rating: issue.rating,
            meTooCount: issue.me_too_count,
            status: issue.issue_status,
            edited: Boolean(issue.edited_at),
          }))}
        />
      </div>
    </div>
  );
}