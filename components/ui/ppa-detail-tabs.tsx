"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import { Card } from "./card";
import { EmptyState } from "./empty-state";
import { PublicAnswer } from "./public-answer";
import { Rating } from "./rating";
import { AnswerQuestionModal, AskQuestionModal } from "@/components/forms/qna-actions";

export type PpaReview = {
  id: string;
  author: string;
  createdAt?: string;
  rating: number;
  title?: string;
  body: string;
  tags?: readonly string[];
};

export type PpaQuestion = {
  id: string;
  author: string;
  createdAt?: string;
  body: string;
  answers?: readonly {
    body: string;
    author?: string;
    createdAt?: string;
    isPublic: boolean;
  }[];
};

type DetailTab = "reviews" | "questions";

export type PpaDetailTabsProps = {
  ppaId: string;
  reviews: readonly PpaReview[];
  questions: readonly PpaQuestion[];
  initialTab?: DetailTab;
};

export function PpaDetailTabs({ ppaId, reviews, questions, initialTab = "reviews" }: PpaDetailTabsProps) {
  const [activeTab, setActiveTab] = useState<DetailTab>(initialTab);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const tabs: DetailTab[] = ["reviews", "questions"];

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
      <div role="tablist" aria-label="Reviews and questions" className="flex border-b border-border">
        {tabs.map((tab, index) => {
          const selected = activeTab === tab;
          const count = tab === "reviews" ? reviews.length : questions.length;
          const label = tab === "reviews" ? "Reviews" : "Questions";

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
        ) : questions.length > 0 ? (
          <ul className="space-y-4">
            {questions.map((question) => (
              <li key={question.id}>
                <Card className="p-5 sm:p-6">
                  <article>
                    <h3 className="text-base font-bold">Question</h3>
                    <p className="mt-2 whitespace-pre-wrap text-ink">{question.body}</p>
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
                    {question.answers?.filter((answer) => answer.isPublic).map((answer, index) => (
                      <PublicAnswer
                        key={`${question.id}-answer-${index}`}
                        body={answer.body}
                        author={answer.author}
                        createdAt={answer.createdAt}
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
        )}
      </div>
    </section>
  );
}
