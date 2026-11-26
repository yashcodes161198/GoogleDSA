import { readFileSync } from "node:fs";
import {
  materializeRevisionQueue,
  resetRevisionQueue,
  selectRevisionQueue,
} from "../lib/revision/selectRevisionQueue";
import { getProblemProgressStatus } from "../lib/revision/problemProgressStatus";
import {
  applyOptimisticRevision,
  reconcileRevisionCount,
} from "../lib/revision/optimisticRevision";
import type { ProblemWithProgress } from "../lib/types";
import { revisedSessionIds, updateRevisionSession } from "../lib/revision/session";

function assert(condition: boolean, message: string) {
  if (!condition) {
    console.error(`FAIL: ${message}`);
    process.exit(1);
  }
}

const now = new Date("2026-09-18T00:00:00.000Z");

function problem(
  id: string,
  options: {
    status?: ProblemWithProgress["status"];
    solvedAt?: string | null;
    revisedAt?: string | null;
    revisionCount?: number;
    frequency?: number;
  } = {}
): ProblemWithProgress {
  const solvedAt = Object.prototype.hasOwnProperty.call(options, "solvedAt")
    ? options.solvedAt ?? null
    : "2026-09-10T00:00:00.000Z";
  return {
    id,
    slug: id,
    title: id,
    difficulty: "MEDIUM",
    frequency: options.frequency ?? 50,
    acceptance_rate: 0,
    link: `https://example.com/${id}`,
    links: [],
    topics: [],
    status: options.status ?? "solved",
    user_problem: {
      user_id: "user",
      problem_id: id,
      status: options.status ?? "solved",
      notes: null,
      solved_at: solvedAt,
      ease_factor: 2.5,
      interval_days: 1,
      repetitions: 0,
      next_review_at: null,
      last_reviewed_at: null,
      revision_count: options.revisionCount ?? 0,
      last_revised_at: options.revisedAt ?? null,
      last_solve_seconds: null,
      best_solve_seconds: null,
      is_favorite: false,
    },
  };
}

const queue = selectRevisionQueue(
  [
    problem("recent", { solvedAt: "2026-09-17T00:00:01.000Z" }),
    problem("boundary", { solvedAt: "2026-09-16T00:00:00.000Z" }),
    problem("unsolved", { status: "unsolved" }),
    problem("twice", { revisionCount: 2 }),
    problem("once-old", {
      revisionCount: 1,
      revisedAt: "2026-09-01T00:00:00.000Z",
    }),
    problem("once-new", {
      revisionCount: 1,
      revisedAt: "2026-09-05T00:00:00.000Z",
    }),
    problem("legacy", { solvedAt: null }),
  ],
  { limit: 10, now }
);

assert(!queue.some((p) => p.id === "recent"), "exclude solves inside 48 hours");
assert(queue.some((p) => p.id === "boundary"), "include the 48-hour boundary");
assert(!queue.some((p) => p.id === "unsolved"), "exclude unsolved problems");
assert(queue.some((p) => p.id === "legacy"), "include legacy rows with no solved_at");
assert(
  queue.findIndex((p) => p.id === "legacy") <
    queue.findIndex((p) => p.id === "once-old"),
  "keep zero-revision questions ahead of revised questions even without a solve timestamp"
);
assert(
  queue.findIndex((p) => p.id === "boundary") <
    queue.findIndex((p) => p.id === "legacy"),
  "put missing solve timestamps after dated zero-revision questions"
);
assert(
  queue.findIndex((p) => p.id === "once-old") <
    queue.findIndex((p) => p.id === "once-new"),
  "order revised questions by oldest last revision"
);
assert(
  selectRevisionQueue([
    problem("old-solve-revised", {
      solvedAt: "2026-08-01T00:00:00.000Z",
      revisedAt: "2026-09-01T00:00:00.000Z",
      revisionCount: 4,
    }),
    problem("new-solve-unrevised", {
      solvedAt: "2026-09-15T00:00:00.000Z",
    }),
  ], { limit: 10, now }).map((p) => p.id).join() ===
    "new-solve-unrevised,old-solve-revised",
  "use zero revisions before last revision age"
);

const dated = Array.from({ length: 12 }, (_, index) =>
  problem(`dated-${String(index + 1).padStart(2, "0")}`, {
    solvedAt: `2026-09-${String(index + 1).padStart(2, "0")}T00:00:00.000Z`,
    revisedAt: index === 0 ? now.toISOString() : null,
    revisionCount: index === 0 ? 20 : 0,
    frequency: index === 0 ? 1 : 100,
  })
);
assert(
  selectRevisionQueue([...dated].reverse(), { limit: 10, now })
    .map((p) => p.id).join() === dated.slice(1, 11).map((p) => p.id).join(),
  "take the ten oldest eligible zero-revision solves regardless of frequency"
);

const revised = Array.from({ length: 12 }, (_, index) =>
  problem(`revised-${String(index + 1).padStart(2, "0")}`, {
    solvedAt: `2026-08-${String(12 - index).padStart(2, "0")}T00:00:00.000Z`,
    revisedAt: `2026-09-${String(index + 1).padStart(2, "0")}T00:00:00.000Z`,
    revisionCount: index % 2 ? 1 : 9,
    frequency: index === 0 ? 1 : 100,
  })
);
assert(
  selectRevisionQueue([...revised].reverse(), { limit: 10, now })
    .map((p) => p.id).join() === revised.slice(0, 10).map((p) => p.id).join(),
  "when no zero-revision questions remain, take the ten oldest last revisions"
);
assert(
  selectRevisionQueue([
    problem("revised-recent", { revisionCount: 1, revisedAt: "2026-09-16T00:00:01.000Z" }),
    problem("revised-boundary", { revisionCount: 1, revisedAt: "2026-09-16T00:00:00.000Z" }),
    problem("revised-today", { revisionCount: 1, revisedAt: now.toISOString() }),
  ], { limit: 10, now }).map((p) => p.id).join() === "revised-boundary",
  "exclude revisions inside 48 hours and include the boundary"
);
assert(
  selectRevisionQueue([problem("excluded"), problem("allowed")], {
    limit: 10,
    now,
    excludeIds: ["excluded"],
  }).map((p) => p.id).join() === "allowed",
  "honor excluded IDs"
);

const selected = selectRevisionQueue(
  Array.from({ length: 11 }, (_, index) => problem(`slot-${String(index + 1).padStart(2, "0")}`, {
    solvedAt: `2026-09-${String(index + 1).padStart(2, "0")}T00:00:00.000Z`,
  })),
  { limit: 10, now }
);
const selectedIds = selected.map(p => p.id);
const session = updateRevisionSession(null, selected, null, now);
const afterMark = selected.map((p, index) => index === 4
  ? problem(p.id, { solvedAt: p.user_problem?.solved_at, revisionCount: 1, revisedAt: now.toISOString() })
  : p).concat(problem("slot-11", { solvedAt: "2026-09-11T00:00:00.000Z" }));
const visibleAfterMark = materializeRevisionQueue(selectedIds, afterMark);
assert(updateRevisionSession(session, afterMark) === session, "reloading restores the saved list instead of selecting a fresh queue");
assert(revisedSessionIds(session, afterMark).has("slot-05"), "completion uses revision count, independent of today's date");
const replacedSession = updateRevisionSession(session, afterMark, session.version, now);
assert(!replacedSession.entries.some(entry => entry.id === "slot-05") && replacedSession.entries.some(entry => entry.id === "slot-11"), "explicit replacement saves the new list");
assert(updateRevisionSession(replacedSession, afterMark, session.version, now) === replacedSession, "stale replacement leaves the new list intact");
assert(revisedSessionIds(session, selected).size === 0, "a failed optimistic revision rolls back completion");
const afterStatusChange = afterMark.map(p => p.id === "slot-04" || p.id === "slot-05"
  ? { ...p, status: "unsolved" as const }
  : p).filter(p => p.id !== "slot-06");
const repairedSession = updateRevisionSession(session, afterStatusChange, null, now);
assert(repairedSession.version === session.version + 1, "repair advances the saved list version");
assert(
  repairedSession.entries.map(entry => entry.id).join() === selectedIds.filter(id => id !== "slot-04" && id !== "slot-06").join(),
  "repair removes unavailable pending questions and preserves completed entries, order, and membership"
);
assert(updateRevisionSession(repairedSession, afterStatusChange, session.version, now) === repairedSession,
  "a stale replacement cannot replace a repaired list");
assert(
  visibleAfterMark.map(p => p.id).join() === selectedIds.join() &&
    visibleAfterMark.length === 10 &&
    visibleAfterMark.filter(p => p.user_problem?.last_revised_at === now.toISOString()).length === 1,
  "marking revised and refreshing progress keep ten questions in place and show one revised"
);
assert(
  selectRevisionQueue(afterMark, { limit: 10, now }).map(p => p.id).join() ===
    selectedIds.filter(id => id !== "slot-05").concat("slot-11").join(),
  "the marked question is ineligible when the next queue is selected"
);
assert(
  resetRevisionQueue(
    visibleAfterMark,
    new Set(["slot-05"]),
    selectRevisionQueue(afterMark, { limit: 10, now, excludeIds: selectedIds }),
    10
  ).map(p => p.id).join() === selectedIds.filter(id => id !== "slot-05").concat("slot-11").join(),
  "Replace revised removes checked questions and selects an eligible replacement"
);

const current = [
  problem("keep-1"),
  problem("replace-1"),
  problem("keep-2"),
  problem("replace-2"),
];
const reset = resetRevisionQueue(
  current,
  new Set(["replace-1", "replace-2"]),
  [
    problem("new-1"),
    problem("new-1"),
    problem("new-2"),
    problem("new-3"),
  ],
  4
);
assert(
  reset.map((p) => p.id).join() === "keep-1,keep-2,new-1,new-2",
  "preserve unchecked questions and show the oldest solves first"
);
assert(
  new Set(reset.map((p) => p.id)).size === reset.length,
  "never return duplicate cards"
);
assert(
  resetRevisionQueue(current, new Set(current.map((p) => p.id)), [], 10)
    .length === 0,
  "return fewer than ten when no replacements exist"
);

assert(
  getProblemProgressStatus(problem("status-unsolved", {
    status: "unsolved",
    revisionCount: 8,
  })) === "unsolved",
  "unsolved takes precedence over historical revision count"
);
assert(
  getProblemProgressStatus(problem("status-solved")) === "solved",
  "solved with no revisions has the solved status"
);
assert(
  [1, 2, 3, 4, 20]
    .map((revisionCount) =>
      getProblemProgressStatus(
        problem(`status-${revisionCount}`, { revisionCount })
      )
    )
    .join() ===
    "revised-once,revised-twice,revised-three,revised-many,revised-many",
  "map revision counts to exclusive status buckets"
);

const beforeOptimisticRevision = problem("optimistic", { revisionCount: 2 });
const optimisticRevision = applyOptimisticRevision(
  beforeOptimisticRevision,
  now.toISOString()
);
assert(
  optimisticRevision.user_problem?.revision_count === 3 &&
    optimisticRevision.user_problem.last_revised_at === now.toISOString(),
  "apply the revision count and timestamp before the server responds"
);
assert(
  beforeOptimisticRevision.user_problem?.revision_count === 2,
  "keep the original problem available for rollback"
);
assert(
  reconcileRevisionCount(optimisticRevision, 4).user_problem?.revision_count ===
    4,
  "reconcile optimistic state with the atomic server count"
);

const reviseCardSource = readFileSync(
  new URL("../components/ReviseCard.tsx", import.meta.url),
  "utf8"
);
assert(
  reviseCardSource.indexOf("void toggleRevised(problemId)") <
    reviseCardSource.indexOf("void stopAndPersist(problemId)"),
  "mark the UI revised before starting timer persistence"
);
assert(
  !reviseCardSource.includes("router.refresh()"),
  "do not fetch the revise page again after marking a problem"
);

const migrationSource = readFileSync(
  new URL(
    "../supabase/migrations/010_remove_attempted_status.sql",
    import.meta.url
  ),
  "utf8"
);
assert(
  migrationSource.includes("SET status = 'unsolved'") &&
    migrationSource.includes("WHERE status = 'attempted'"),
  "migrate legacy attempted rows to unsolved"
);
assert(
  migrationSource.includes("CHECK (status IN ('unsolved', 'solved'))"),
  "restrict persisted problem status to unsolved and solved"
);

console.log("Revision queue tests passed");
