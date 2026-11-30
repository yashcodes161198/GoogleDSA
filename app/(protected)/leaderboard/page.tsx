import { PageHeading } from "@/components/PageHeading";
import { LeaderboardStandings } from "@/components/LeaderboardStandings";
import { LeaderboardDiscussion } from "@/components/LeaderboardDiscussion";
import { getCurrentUser, getLeaderboardComments, getScoreActivity, getWeeklyLeaderboard, getPreviousWeeklyWinners } from "@/lib/data";
import { formatLeaderboardWeek } from "@/lib/leaderboard/points";

const RULES = [
  { event: "Solve a new question", medium: 4, hard: 8 },
  { event: "First revision", medium: 2, hard: 4 },
  { event: "Later revisions", medium: 1, hard: 2 },
];

export default async function LeaderboardPage({ searchParams }: {
  searchParams: Promise<{ user?: string | string[]; week?: string | string[] }>;
}) {
  const now = new Date();
  const [user, leaderboard, discussion, query, past] = await Promise.all([
    getCurrentUser(),
    getWeeklyLeaderboard(),
    getLeaderboardComments(),
    searchParams,
    getPreviousWeeklyWinners(now),
  ]);
  const weekLabel = formatLeaderboardWeek(now);
  const selectedWeek = past.weeks.find(week => week.start === query.week);
  const selectedWinner = selectedWeek?.winners.find(entry => entry.user_id === query.user);
  const selectedEntry = !query.week ? leaderboard.entries.find((entry) => entry.user_id === query.user) : undefined;
  const historyEntry = selectedWinner ?? selectedEntry;
  const historyDate = selectedWinner && selectedWeek ? new Date(selectedWeek.start) : now;
  const initialSelected = historyEntry
    ? { userId: historyEntry.user_id, week: selectedWinner && selectedWeek ? selectedWeek.start : null }
    : null;
  const initialHistory = historyEntry
    ? await getScoreActivity(historyDate, { userId: historyEntry.user_id, period: "week" })
    : null;

  return (
    <div className="space-y-6">
      <div>
        <PageHeading
          title="Weekly leaderboard"
          description={`Week of ${weekLabel}. Resets Monday at 00:00 IST.`}
        />
        <details className="mt-3 text-sm text-zinc-500">
          <summary className="w-fit cursor-pointer hover:text-zinc-700 dark:hover:text-zinc-300">
            How points work
          </summary>
          <div className="mt-3 max-w-md rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
            <table className="w-full">
              <thead>
                <tr className="text-left">
                  <th className="pb-2 font-medium">Event</th>
                  <th className="pb-2 font-medium">Medium</th>
                  <th className="pb-2 font-medium">Hard</th>
                </tr>
              </thead>
              <tbody>
                {RULES.map((rule) => (
                  <tr
                    key={rule.event}
                    className="border-t border-zinc-200 dark:border-zinc-800"
                  >
                    <td className="py-2 text-zinc-700 dark:text-zinc-300">
                      {rule.event}
                    </td>
                    <td className="py-2">{rule.medium}</td>
                    <td className="py-2">{rule.hard}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </div>

      <LeaderboardStandings
        now={now.toISOString()}
        currentUserId={user?.id ?? null}
        leaderboard={leaderboard}
        past={past}
        initialSelected={initialSelected}
        initialHistory={initialHistory}
      />
      {user && (
        <LeaderboardDiscussion
          comments={discussion.comments}
          nextCursor={discussion.nextCursor}
          error={discussion.error}
          currentUserId={user.id}
        />
      )}
    </div>
  );
}
