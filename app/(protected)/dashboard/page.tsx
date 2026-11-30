import { DashboardClient } from "@/components/DashboardClient";
import {
  getActiveInterviewSession,
  getCurrentDisplayName,
  computeStatsFromProblems,
  getProblemsWithProgress,
} from "@/lib/data";
import { DAILY_REVISION_LIMIT } from "@/lib/config";
import { selectRevisionQueue } from "@/lib/revision/selectRevisionQueue";
import {
  estimateDaysToFinish,
  getNextProblems,
} from "@/lib/recommendations/nextProblems";

export default async function DashboardPage() {
  const [problems, active, displayName] = await Promise.all([
    getProblemsWithProgress(),
    getActiveInterviewSession(),
    getCurrentDisplayName(),
  ]);
  const stats = computeStatsFromProblems(problems);
  const queue = selectRevisionQueue(problems, { limit: DAILY_REVISION_LIMIT });
  const queuePreview = queue.slice(0, 3).map((problem) => ({
    id: problem.id,
    title: problem.title,
    difficulty: problem.difficulty,
    revisionCount: problem.user_problem?.revision_count ?? 0,
  }));
  const recommendations = getNextProblems(problems, 5);
  const daysToFinish = estimateDaysToFinish(problems, 3);

  return (
    <DashboardClient
      displayName={displayName}
      activeSessionId={active?.id ?? null}
      initialStats={stats}
      initialQueueCount={queue.length}
      initialQueuePreview={queuePreview}
      initialRecommendations={recommendations}
      initialDaysToFinish={daysToFinish}
    />
  );
}
