"use client";

import { useRef, useState, type MouseEvent } from "react";
import { Eye, Trophy, X } from "lucide-react";
import { ScoreHistory } from "@/components/ScoreHistory";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { ActivitySummary, ScoreActivity } from "@/lib/activity";
import { formatLeaderboardWeek } from "@/lib/leaderboard/points";
import type { Cursor } from "@/lib/pagination";
import type { LeaderboardEntry } from "@/lib/types";
import styles from "@/app/(protected)/leaderboard/winners.module.css";

export type ScoreHistoryPayload = {
  events: ScoreActivity[];
  summary: ActivitySummary[];
  nextCursor: Cursor | null;
  error: string | null;
};

type SelectedTarget = {
  userId: string;
  week: string | null;
};

function targetKey(target: SelectedTarget) {
  return `${target.week ?? "current"}:${target.userId}`;
}

export function LeaderboardStandings({
  now,
  currentUserId,
  leaderboard,
  past,
  initialSelected,
  initialHistory,
}: {
  now: string;
  currentUserId: string | null;
  leaderboard: { entries: LeaderboardEntry[]; unavailable: boolean };
  past: { weeks: { start: string; winners: LeaderboardEntry[] }[]; error: string | null };
  initialSelected: SelectedTarget | null;
  initialHistory: ScoreHistoryPayload | null;
}) {
  const [selected, setSelected] = useState<SelectedTarget | null>(initialSelected);
  const [historyByKey, setHistoryByKey] = useState<Record<string, ScoreHistoryPayload>>(() =>
    initialSelected && initialHistory ? { [targetKey(initialSelected)]: initialHistory } : {},
  );
  const [loadingKey, setLoadingKey] = useState<string | null>(null);
  const requestId = useRef(0);

  function isPlainLeftClick(event: MouseEvent<HTMLAnchorElement>) {
    return (
      event.button === 0 &&
      !event.metaKey &&
      !event.ctrlKey &&
      !event.shiftKey &&
      !event.altKey
    );
  }

  async function toggleHistory(
    event: MouseEvent<HTMLAnchorElement>,
    nextTarget: SelectedTarget | null,
    href: string,
  ) {
    if (!isPlainLeftClick(event)) return;
    event.preventDefault();
    window.history.replaceState(null, "", href);

    const currentRequest = ++requestId.current;
    if (!nextTarget) {
      setSelected(null);
      setLoadingKey(null);
      return;
    }

    const key = targetKey(nextTarget);
    setSelected(nextTarget);
    setLoadingKey(key);

    try {
      const params = new URLSearchParams({
        user: nextTarget.userId,
        period: "week",
        now: nextTarget.week ?? now,
        summary: "1",
      });
      const response = await fetch(`/api/activity?${params}`, { cache: "no-store" });
      const payload = (await response.json().catch(() => null)) as ScoreHistoryPayload | null;
      if (requestId.current !== currentRequest) return;
      if (!response.ok || !payload) {
        setHistoryByKey((previous) => ({
          ...previous,
          [key]: {
            events: [],
            summary: [],
            nextCursor: null,
            error: payload?.error ?? "Score history could not be loaded. Try again in a moment.",
          },
        }));
      } else {
        setHistoryByKey((previous) => ({ ...previous, [key]: payload }));
      }
    } catch {
      if (requestId.current !== currentRequest) return;
      setHistoryByKey((previous) => ({
        ...previous,
        [key]: {
          events: [],
          summary: [],
          nextCursor: null,
          error: "Score history could not be loaded. Try again in a moment.",
        },
      }));
    } finally {
      if (requestId.current === currentRequest) {
        setLoadingKey(null);
      }
    }
  }

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>This week</CardTitle>
          <p className="text-sm text-zinc-500">Select the eye beside any player to see their daily points and scoring activity.</p>
        </CardHeader>
        <CardContent>
          {leaderboard.unavailable ? (
            <p className="text-sm text-zinc-500">
              The leaderboard is not available yet. You can continue solving and
              revising questions.
            </p>
          ) : leaderboard.entries.length === 0 ? (
            <p className="text-sm text-zinc-500">
              No points yet this week. Solve or revise a medium or hard question
              to appear here.
            </p>
          ) : (
            <ol className="space-y-2">
              {leaderboard.entries.map((entry) => {
                const isCurrentUser = entry.user_id === currentUserId;
                const isSelected = selected?.week === null && selected.userId === entry.user_id;
                const key = targetKey({ userId: entry.user_id, week: null });
                const history = historyByKey[key];
                const href = isSelected ? "/leaderboard" : `/leaderboard?user=${encodeURIComponent(entry.user_id)}`;
                return (
                  <li key={entry.user_id} className="min-w-0">
                    <div
                      className={
                        isCurrentUser
                          ? "flex items-center justify-between gap-3 rounded-lg bg-blue-50 px-3 py-2 dark:bg-blue-950"
                          : "flex items-center justify-between gap-3 rounded-lg px-3 py-2"
                      }
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="w-6 text-sm font-semibold text-zinc-500">
                          {entry.rank}
                        </span>
                        <span className="truncate font-medium">
                          {entry.display_name}
                          {isCurrentUser ? " (you)" : ""}
                        </span>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="text-sm font-semibold">{entry.points} pts</span>
                        <a
                          href={href}
                          onClick={(event) =>
                            void toggleHistory(
                              event,
                              isSelected ? null : { userId: entry.user_id, week: null },
                              href,
                            )
                          }
                          aria-label={`${isSelected ? "Hide" : "View"} ${entry.display_name}'s score history`}
                          aria-expanded={isSelected}
                          aria-controls={isSelected ? "leaderboard-score-history" : undefined}
                          title={`${isSelected ? "Hide" : "View"} ${entry.display_name}'s score history`}
                          className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg transition-colors hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:hover:bg-zinc-800 ${isSelected ? "text-blue-600 dark:text-blue-400" : "text-zinc-500"}`}
                        >
                          {isSelected ? <X size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
                        </a>
                      </div>
                    </div>
                    {isSelected && (
                      <div id="leaderboard-score-history" className="my-3">
                        {loadingKey === key && !history ? (
                          <div className="surface p-6 text-sm text-muted" role="status">
                            Loading {entry.display_name}&apos;s score history…
                          </div>
                        ) : history ? (
                          <ScoreHistory
                            key={`${key}:${now}`}
                            events={history.events}
                            error={history.error}
                            now={now}
                            summary={history.summary}
                            nextCursor={history.nextCursor}
                            userId={entry.user_id}
                            period="week"
                            title={`${entry.display_name}'s score history`}
                          />
                        ) : null}
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
        </CardContent>
      </Card>
      <section className={`surface ${styles.archive}`} aria-labelledby="past-winners-title">
        <div className={styles.heading}>
          <span className={styles.trophy}><Trophy size={21} aria-hidden="true" /></span>
          <div>
            <h2 id="past-winners-title">Past weekly winners</h2>
            <p>The last three completed weeks. A place for every winning run.</p>
          </div>
        </div>
        {past.error ? <p className={styles.error} role="status">{past.error}</p> : (
          <ol className={styles.weeks}>
            {past.weeks.map((week, index) => (
              <li key={week.start} className={styles.week}>
                <div className={styles.weekHeading}>
                  <h3>{formatLeaderboardWeek(new Date(week.start))}</h3>
                  <span>{index === 0 ? "Last week" : `${index + 1} weeks ago`}</span>
                </div>
                {week.winners.length === 0 ? (
                  <p className={styles.empty}>No scoring activity this week.</p>
                ) : (
                  <ul className={styles.winners}>
                    {week.winners.map((winner) => {
                      const isSelected = selected?.week === week.start && selected.userId === winner.user_id;
                      const key = targetKey({ userId: winner.user_id, week: week.start });
                      const history = historyByKey[key];
                      const label = `${isSelected ? "Hide" : "View"} ${winner.display_name}'s winning week of ${formatLeaderboardWeek(new Date(week.start))}`;
                      const href = isSelected
                        ? "/leaderboard"
                        : `/leaderboard?user=${encodeURIComponent(winner.user_id)}&week=${encodeURIComponent(week.start)}`;
                      return (
                        <li key={winner.user_id}>
                          <div className={styles.winner}>
                            <div className={styles.person}>
                              <span className={styles.avatar} aria-hidden="true">{winner.display_name.slice(0, 1).toUpperCase()}</span>
                              <div className={styles.name}>
                                <span>{winner.display_name}{winner.user_id === currentUserId ? " (you)" : ""}</span>
                                <small>{week.winners.length > 1 ? "Joint winner" : "Weekly winner"}</small>
                              </div>
                            </div>
                            <div className={styles.score}><strong>{winner.points} <span>pts</span></strong><small>Final score</small></div>
                            <a
                              href={href}
                              onClick={(event) =>
                                void toggleHistory(
                                  event,
                                  isSelected ? null : { userId: winner.user_id, week: week.start },
                                  href,
                                )
                              }
                              aria-label={label}
                              title={label}
                              aria-expanded={isSelected}
                              aria-controls={isSelected ? "winning-week-history" : undefined}
                              className={styles.view}
                            >
                              {isSelected ? <X size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
                            </a>
                          </div>
                          {isSelected && (
                            <div id="winning-week-history" className={styles.history}>
                              {loadingKey === key && !history ? (
                                <div className="surface p-6 text-sm text-muted" role="status">
                                  Loading {winner.display_name}&apos;s winning week…
                                </div>
                              ) : history ? (
                                <ScoreHistory
                                  key={key}
                                  events={history.events}
                                  error={history.error}
                                  now={week.start}
                                  summary={history.summary}
                                  nextCursor={history.nextCursor}
                                  userId={winner.user_id}
                                  period="week"
                                  completedWeek
                                  title={`${winner.display_name}'s winning week`}
                                />
                              ) : null}
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </li>
            ))}
          </ol>
        )}
      </section>
    </>
  );
}
