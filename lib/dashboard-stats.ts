import { DAILY_REVISION_LIMIT } from "@/lib/config";
import { isPracticeToday } from "@/lib/practice-day";
import type { DashboardStats, ProblemWithProgress } from "@/lib/types";

function revisionStats(problems: ProblemWithProgress[]) {
  const today = new Date();
  let solvedToday = 0;
  let revisionsDoneToday = 0;
  let revisedProblemsToday = 0;
  let notRevisedToday = 0;
  for (const p of problems) {
    const revisedToday = isPracticeToday(p.user_problem?.last_revised_at, today);
    if (revisedToday) {
      revisionsDoneToday += p.user_problem?.daily_revision_count ?? 1;
    }
    if (p.status !== "solved") continue;
    if (isPracticeToday(p.user_problem?.solved_at, today)) solvedToday += 1;
    if (revisedToday) {
      revisedProblemsToday += 1;
    } else {
      notRevisedToday += 1;
    }
  }
  const remainingQuota = Math.max(0, DAILY_REVISION_LIMIT - revisedProblemsToday);
  const revisionsDueToday = Math.min(remainingQuota, notRevisedToday);
  return { solvedToday, revisionsDoneToday, revisionsDueToday };
}

export function computeStatsFromProblems(
  problems: ProblemWithProgress[]
): DashboardStats {
  const now = Date.now();
  const dailyStats = revisionStats(problems);

  const byDifficulty: DashboardStats["byDifficulty"] = {
    EASY: { solved: 0, total: 0 },
    MEDIUM: { solved: 0, total: 0 },
    HARD: { solved: 0, total: 0 },
  };

  const topicMap = new Map<string, { solved: number; total: number }>();

  let solved = 0;
  let reviewsDue = 0;

  for (const p of problems) {
    byDifficulty[p.difficulty].total += 1;
    if (p.status === "solved") {
      solved += 1;
      byDifficulty[p.difficulty].solved += 1;
      if (
        p.user_problem?.next_review_at &&
        new Date(p.user_problem.next_review_at).getTime() <= now
      ) {
        reviewsDue += 1;
      }
    }

    for (const topic of p.topics.length ? p.topics : ["General"]) {
      const entry = topicMap.get(topic) ?? { solved: 0, total: 0 };
      entry.total += 1;
      if (p.status === "solved") entry.solved += 1;
      topicMap.set(topic, entry);
    }
  }

  const topicCoverage = [...topicMap.entries()]
    .map(([topic, stats]) => ({ topic, ...stats }))
    .sort((a, b) => a.solved / a.total - b.solved / b.total)
    .slice(0, 12);

  return {
    total: problems.length,
    solved,
    unsolved: problems.length - solved,
    reviewsDue,
    ...dailyStats,
    byDifficulty,
    topicCoverage,
  };
}
