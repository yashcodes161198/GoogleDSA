"use client";

import { useMemo } from "react";
import Link from "next/link";
import { ArrowUpRight, Check, Timer } from "lucide-react";
import { ValueFlash } from "@/components/interior/value-flash";
import { PageHeading } from "@/components/PageHeading";
import { NextProblemsWidget } from "@/components/NextProblemsWidget";
import { TopicCoverage } from "@/components/TopicCoverage";
import { DifficultyBadge } from "@/components/ui/badge";
import { useSessionLibrary } from "@/components/SessionLibraryProvider";
import { DAILY_REVISION_LIMIT } from "@/lib/config";
import { computeStatsFromProblems } from "@/lib/dashboard-stats";
import { selectRevisionQueue } from "@/lib/revision/selectRevisionQueue";
import {
  DEFAULT_INTERVIEW_CONFIG,
  getInterviewProblemCount,
} from "@/lib/interview/config";
import {
  estimateDaysToFinish,
  getNextProblems,
  type RecommendedProblem,
} from "@/lib/recommendations/nextProblems";
import type { DashboardStats, Difficulty } from "@/lib/types";

export interface DashboardQueuePreviewItem {
  id: string;
  title: string;
  difficulty: Difficulty;
  revisionCount: number;
}

export function DashboardClient({
  displayName,
  activeSessionId,
  initialStats,
  initialQueueCount,
  initialQueuePreview,
  initialRecommendations,
  initialDaysToFinish,
}: {
  displayName: string;
  activeSessionId: string | null;
  initialStats: DashboardStats;
  initialQueueCount: number;
  initialQueuePreview: DashboardQueuePreviewItem[];
  initialRecommendations: RecommendedProblem[];
  initialDaysToFinish: number | null;
}) {
  const { loaded, problems } = useSessionLibrary();

  const live = useMemo(() => {
    if (!loaded) return null;
    const stats = computeStatsFromProblems(problems);
    const queue = selectRevisionQueue(problems, { limit: DAILY_REVISION_LIMIT });
    const queuePreview: DashboardQueuePreviewItem[] = queue.slice(0, 3).map((problem) => ({
      id: problem.id,
      title: problem.title,
      difficulty: problem.difficulty,
      revisionCount: problem.user_problem?.revision_count ?? 0,
    }));
    const recommendations = getNextProblems(problems, 5);
    const daysToFinish = estimateDaysToFinish(problems, 3);
    return {
      stats,
      queueCount: queue.length,
      queuePreview,
      recommendations,
      daysToFinish,
    };
  }, [loaded, problems]);

  const stats = live?.stats ?? initialStats;
  const queueCount = live?.queueCount ?? initialQueueCount;
  const queuePreview = live?.queuePreview ?? initialQueuePreview;
  const recommendations = live?.recommendations ?? initialRecommendations;
  const daysToFinish = live ? live.daysToFinish : initialDaysToFinish;
  const config = DEFAULT_INTERVIEW_CONFIG;

  return (
    <div>
      <PageHeading
        title="Daily practice"
        description={`Welcome back, ${displayName}. Keep learning new problems and revisiting the ones you know.`}
      >
        <Link href="/problems" className="button-link secondary">
          Browse problems <ArrowUpRight size={15} aria-hidden="true" />
        </Link>
      </PageHeading>
      <dl className="study-summary">
        <div>
          <dt>Solved today</dt>
          <dd><ValueFlash value={stats.solvedToday} /></dd>
        </div>
        <div>
          <dt>Revised today</dt>
          <dd><ValueFlash value={stats.revisionsDoneToday} /></dd>
        </div>
        <div>
          <dt>Problems solved</dt>
          <dd>
            <ValueFlash value={stats.solved} /> <small>/ {stats.total}</small>
          </dd>
        </div>
        <div>
          <dt>Still to solve</dt>
          <dd><ValueFlash value={stats.unsolved} /></dd>
        </div>
      </dl>
      <div className="daily-grid mb-8">
        <section
          className="surface daily-revision"
          aria-labelledby="daily-revision-title"
        >
          <div className="section-heading">
            <h2 id="daily-revision-title">Today’s revision</h2>
            <span className="text-xs text-muted">
              {queueCount} in your queue
            </span>
          </div>
          {queueCount ? (
            <ol className="queue-preview">
              {queuePreview.map((problem, index) => (
                <li key={problem.id}>
                  <span className="queue-marker">{index + 1}</span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{problem.title}</p>
                    <p className="mt-1 text-xs text-muted">
                      {problem.revisionCount} revisions
                    </p>
                  </div>
                  <DifficultyBadge difficulty={problem.difficulty} />
                </li>
              ))}
            </ol>
          ) : (
            <div className="py-6">
              <Check size={24} className="mb-3 text-muted" aria-hidden="true" />
              <p className="font-medium">No questions queued right now</p>
              <p className="mt-2 max-w-md text-sm leading-relaxed text-muted">
                Questions become eligible 48 hours after you solve or revise
                them. Keep practicing, then return for your next revision.
              </p>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <Link href="/revise" className="button-link">
              Open revision queue
            </Link>
            <span className="text-xs text-muted">
              Up to {DAILY_REVISION_LIMIT} questions a day
            </span>
          </div>
        </section>
        <section
          className="daily-interview"
          aria-labelledby="daily-interview-title"
        >
          <div className="mb-3 flex items-center justify-between">
            <h2 id="daily-interview-title">Daily interview practice</h2>
            <Timer
              size={20}
              className="text-[var(--accent-text)]"
              aria-hidden="true"
            />
          </div>
          <p>
            {activeSessionId
              ? "Your interview is in progress. Pick up where you left off."
              : "Set aside a focused session to solve under interview conditions."}
          </p>
          {!activeSessionId && (
            <div className="interview-facts">
              <div>
                <strong>{getInterviewProblemCount(config)}</strong>
                <span>questions</span>
              </div>
              <div>
                <strong>{config.durationMinutes}</strong>
                <span>minutes</span>
              </div>
            </div>
          )}
          {activeSessionId && (
            <p className="my-6 font-medium">Active session ready to resume</p>
          )}
          <Link
            href={activeSessionId ? `/interview/${activeSessionId}` : "/interview"}
            className="button-link"
          >
            {activeSessionId ? "Resume interview" : "Set up an interview"}
          </Link>
          <p className="mt-4 text-xs">
            {activeSessionId
              ? "Your completed questions are saved."
              : "Use the default session or customize your mix."}
          </p>
        </section>
      </div>
      <div className="coverage-grid">
        <NextProblemsWidget
          recommendations={recommendations}
          daysToFinish={daysToFinish}
        />
        <div className="space-y-6">
          <TopicCoverage topics={stats.topicCoverage} />
          <section className="surface p-6" aria-labelledby="difficulty-heading">
            <div className="section-heading">
              <h2 id="difficulty-heading">Difficulty breakdown</h2>
            </div>
            <div className="space-y-4">
              {(["EASY", "MEDIUM", "HARD"] as const).map((difficulty) => {
                const { solved, total } = stats.byDifficulty[difficulty];
                return (
                  <div
                    key={difficulty}
                    className="flex items-center justify-between gap-4"
                  >
                    <DifficultyBadge difficulty={difficulty} />
                    <span className="text-sm tabular-nums text-muted">
                      {solved} / {total} solved
                    </span>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
