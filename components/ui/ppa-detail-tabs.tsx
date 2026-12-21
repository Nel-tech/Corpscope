"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import { Card } from "./card";
import { EmptyState } from "./empty-state";
import { PublicAnswer } from "./public-answer";
import { Rating } from "./rating";
import { AnswerQuestionModal, AskQuestionModal } from "@/components/forms/qna-actions";
import { OwnerMenu, ReportButton } from "@/components/forms/item-actions";

export type PpaReview = {
  id: string;
  author: string;
  createdAt?: string;
  rating: number;
  title?: string;
  body: string;
  tags?: readonly string[];
  edited?: boolean;
};

export type PpaQuestion = {
  id: string;
  author: string;
  createdAt?: string;
  body: string;
  edited?: boolean;
  answers?: readonly {
    id: string;
    body: string;
    author?: string;
    createdAt?: string;
    isPublic: boolean;
    edited?: boolean;
  }[];
};

export type PpaIssue = {
  id: string;
  author: string;
  createdAt?: string;
  body: string;
  category: string;
  rating: number | null;
  meTooCount: number;
  status: "ongoing" | "resolved";
  edited?: boolean;
};

type DetailTab = "reviews" | "questions" | "issues";

export type PpaDetailTabsProps = {
  ppaId: string;
  reviews: readonly PpaReview[];
  questions: readonly PpaQuestion[];
  issues: readonly PpaIssue[];
  initialTab?: DetailTab;
};

export function PpaDetailTabs({ ppaId, reviews, questions, issues, initialTab = "reviews" }: PpaDetailTabsProps) {
  const [activeTab, setActiveTab] = useState<DetailTab>(initialTab);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const tabs: DetailTab[] = ["reviews", "questions", "issues"];
  const categoryCounts = new Map<string, number>();
  for (const issue of issues) {
    categoryCounts.set(issue.category, (categoryCounts.get(issue.category) ?? 0) + 1);
  }
  const commonCategories = [...categoryCounts.entries()]
    .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]));

  function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, currentIndex: number) {
    let nextIndex: number;

    switch (event.key) {
      case "ArrowRight":
        nextIndex = (currentIndex + 1) % tabs.length;
        break;
      case "ArrowLeft":
        nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
        break;
      case "Home":
        nextIndex = 0;
        break;
      case "End":
        nextIndex = tabs.length - 1;
        break;
      default:
        return;
    }

    event.preventDefault();
    setActiveTab(tabs[nextIndex]);
    tabRefs.current[nextIndex]?.focus();
  }

  return (
    <section aria-label="PPA experiences">
      <div className="mb-4 flex justify-end"><AskQuestionModal ppaId={ppaId} /></div>
      <div role="tablist" aria-label="Reviews, questions, and issues" className="flex border-b border-border">
        {tabs.map((tab, index) => {
          const selected = activeTab === tab;
          const count = tab === "reviews" ? reviews.length : tab === "questions" ? questions.length : issues.length;
          const label = tab === "reviews" ? "Reviews" : tab === "questions" ? "Questions" : "Issues";

          return (
            <button
              key={tab}
              ref={(element) => {
                tabRefs.current[index] = element;
              }}
              type="button"
              role="tab"
              id={`ppa-${tab}-tab`}
              aria-selected={selected}
              aria-controls={`ppa-${tab}-panel`}
              tabIndex={selected ? 0 : -1}
              onClick={() => setActiveTab(tab)}
              onKeyDown={(event) => handleTabKeyDown(event, index)}
              className={`min-h-12 border-b-2 px-4 text-sm font-bold sm:px-6 ${
                selected
                  ? "border-primary text-primary"
                  : "border-transparent text-muted hover:text-ink"
              }`}
            >
              {label} <span className="ml-1 tabular-nums">({count})</span>
            </button>
          );
        })}
      </div>

      <div
        role="tabpanel"
        id={`ppa-${activeTab}-panel`}
        aria-labelledby={`ppa-${activeTab}-tab`}
        tabIndex={0}
        className="pt-5"
      >
        {activeTab === "reviews" ? (
          reviews.length > 0 ? (
            <ul className="space-y-4">
              {reviews.map((review) => (
                <li key={review.id}>
                  <Card className="p-5 sm:p-6">
                    <article>
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                        <div>
                          {review.title ? <h3 className="text-lg font-bold">{review.title}</h3> : null}
                          <p className="text-sm text-muted">
                            {review.author}
                            {review.createdAt ? (
                              <>
                                <span aria-hidden="true"> · </span>
                                <time>{review.createdAt}</time>
                              </>
                            ) : null}
                          </p>
                        </div>
                        <Rating value={review.rating} />
                      </div>
                      <p className="mt-4 whitespace-pre-wrap text-ink">{review.body}</p>
                      {review.edited ? <p className="mt-2 text-xs font-bold uppercase tracking-wide text-muted">Edited</p> : null}
                      {review.tags && review.tags.length > 0 ? (
                        <ul aria-label="Review tags" className="mt-4 flex flex-wrap gap-2">
                          {review.tags.map((tag) => (
                            <li
                              key={tag}
                              className="inline-flex min-h-9 items-center rounded-full border border-border bg-canvas px-3 text-sm text-ink"
                            >
                              {tag}
                            </li>
                          ))}
                        </ul>
                      ) : null}
                      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-3">
                        <ReportButton targetType="review" targetId={review.id} />
                        <OwnerMenu targetType="review" targetId={review.id} body={review.body} edited={review.edited ?? false} />
                      </div>
                    </article>
                  </Card>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              title="No reviews yet"
              description="Be the first to share what working at this PPA is like."
            />
          )
        ) : activeTab === "questions" ? questions.length > 0 ? (
          <ul className="space-y-4">
            {questions.map((question) => (
              <li key={question.id}>
                <Card className="p-5 sm:p-6">
                  <article>
                    <h3 className="text-base font-bold">Question</h3>
                    <p className="mt-2 whitespace-pre-wrap text-ink">{question.body}</p>
                    {question.edited ? <p className="mt-2 text-xs font-bold uppercase tracking-wide text-muted">Edited</p> : null}
                    <p className="mt-3 text-sm text-muted">
                      Asked by {question.author}
                      {question.createdAt ? (
                        <>
                          <span aria-hidden="true"> · </span>
                          <time>{question.createdAt}</time>
                        </>
                      ) : null}
                    </p>
                    <div className="mt-4"><AnswerQuestionModal questionId={question.id} /></div>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <ReportButton targetType="question" targetId={question.id} />
                      <OwnerMenu targetType="question" targetId={question.id} body={question.body} edited={question.edited ?? false} />
                    </div>
                    {question.answers?.filter((answer) => answer.isPublic).map((answer, index) => (
                      <PublicAnswer
                        key={answer.id}
                        id={answer.id}
                        body={answer.body}
                        author={answer.author}
                        createdAt={answer.createdAt}
                        edited={answer.edited}
                      />
                    ))}
                  </article>
                </Card>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            title="No questions yet"
            description="There are no questions about this PPA yet."
          />
        ) : issues.length > 0 ? (
          <div className="space-y-5">
            <section aria-labelledby="common-issue-categories">
              <h3 id="common-issue-categories" className="text-lg font-bold">Common issue categories</h3>
              {commonCategories.length > 0 ? (
                <ul className="mt-3 flex flex-wrap gap-2">
                  {commonCategories.map(([category, count]) => (
                    <li key={category} className="inline-flex min-h-9 items-center gap-2 rounded-full border border-border bg-canvas px-3 text-sm text-ink">
                      <span>{category.replace(/_/g, " ")}</span>
                      <span className="tabular-nums text-muted" aria-label={`${count} mentions`}>{count}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sm text-muted">No issue categories have been selected yet.</p>
              )}
            </section>
            <ul className="space-y-4">
              {[...issues]
                .sort((left, right) => right.meTooCount - left.meTooCount || left.id.localeCompare(right.id))
                .map((issue) => (
                  <li key={issue.id}>
                    <Card className="p-5 sm:p-6">
                      <article>
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <span className={`inline-flex min-h-7 items-center rounded-full px-3 text-xs font-bold uppercase tracking-wide ${issue.status === "ongoing" ? "bg-[#FFF3D1] text-[#654200]" : "bg-canvas text-muted"}`}>
                              {issue.status}
                            </span>
                            <p className="mt-2 text-sm text-muted">
                              Shared by {issue.author}
                              {issue.createdAt ? <> <span aria-hidden="true">·</span> <time>{issue.createdAt}</time></> : null}
                            </p>
                          </div>
                          <p className="inline-flex min-h-10 items-center rounded-full border border-border px-3 text-sm font-bold text-ink">
                            Me too <span className="ml-2 tabular-nums">{issue.meTooCount}</span>
                          </p>
                        </div>
                        {issue.rating !== null ? <div className="mt-3"><Rating value={issue.rating} /></div> : null}
                        <p className="mt-4 whitespace-pre-wrap text-ink">{issue.body}</p>
                        <p className="mt-4 inline-flex min-h-9 items-center rounded-full border border-border bg-canvas px-3 text-sm text-ink">
                          {issue.category.replace(/_/g, " ")}
                        </p>
                          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border pt-3">
                            <ReportButton targetType="issue" targetId={issue.id} />
                            <OwnerMenu targetType="issue" targetId={issue.id} body={issue.body} edited={issue.edited ?? false} issueStatus={issue.status} />
                          </div>
                      </article>
                    </Card>
                  </li>
                ))}
            </ul>
          </div>
        ) : (
          <EmptyState
            title="No issues shared yet"
            description="There are no issues reported for this PPA yet."
          />
        )}
      </div>
    </section>
  );
}
