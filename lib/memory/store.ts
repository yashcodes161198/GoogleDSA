import { randomUUID } from "crypto";
import { updateRevisionSession, type RevisionSession } from "@/lib/revision/session";
import type { LeaderboardComment } from "@/lib/leaderboard/comments";
import { LOCAL_ADMIN } from "@/lib/config";
import {
  leaderboardPoints,
  leaderboardWeekBounds,
  rankLeaderboardTotals,
  type LeaderboardEventType,
} from "@/lib/leaderboard/points";
import { loadProblemsFromCsv } from "@/lib/problems-csv";
import { initialSrsOnSolve } from "@/lib/srs/sm2";
import { isPracticeToday } from "@/lib/practice-day";
import { activityBounds, type ActivityPeriod, type ScoreActivity } from "@/lib/activity";
import {
  selectRevisionQueue,
  type RevisionQueueOptions,
} from "@/lib/revision/selectRevisionQueue";
import type {
  Difficulty,
  InterviewSession,
  InterviewSessionProblem,
  InterviewSessionStatus,
  LeaderboardEntry,
  Problem,
  ProblemStatus,
  ProblemWithProgress,
  UserProblem,
} from "@/lib/types";

type LeaderboardEvent = {
  id: string;
  user_id: string;
  problem_id: string;
  difficulty: Difficulty;
  event_type: LeaderboardEventType;
  points: number;
  revision_number: number | null;
  created_at: string;
};

type UserProblemRow = UserProblem;

function userProblemKey(userId: string, problemId: string) {
  return `${userId}:${problemId}`;
}

class MemoryStore {
  private revisionSessions = new Map<string, RevisionSession>();
  private interviewProgressRecorded = new Set<string>();

  getRevisionSession(userId: string, expectedVersion: number | null = null) {
    this.revisionSessions ??= new Map();
    const session = updateRevisionSession(this.revisionSessions.get(userId) ?? null,
      this.getProblemsWithProgress(userId), expectedVersion);
    this.revisionSessions.set(userId, session);
    return session;
  }

  problems: Problem[] = [];
  userProblems = new Map<string, UserProblemRow>();
  interviewSessions: InterviewSession[] = [];
  interviewSessionProblems: InterviewSessionProblem[] = [];
  leaderboardEvents: LeaderboardEvent[] = [];
  leaderboardComments: LeaderboardComment[] = [];
  displayName = LOCAL_ADMIN.email.split("@")[0];
  private seeded = false;
  private awardIdentities = new Set<string>();
  private progressRequests = new Map<string, { input: string; result: unknown }>();

  runProgressRequest<T>(userId: string, requestId: string, input: unknown, work: () => T): T {
    const key = `${userId}:${requestId}`;
    const encoded = JSON.stringify(input);
    const previous = this.progressRequests.get(key);
    if (previous) {
      if (previous.input !== encoded) throw new Error("Request identifier already used");
      return previous.result as T;
    }
    const result = work();
    this.progressRequests.set(key, { input: encoded, result });
    return result;
  }

  ensureSeeded() {
    if (this.seeded) return;
    this.problems = loadProblemsFromCsv();
    this.seeded = true;
  }

  getProblemsCatalog(): Problem[] {
    this.ensureSeeded();
    return [...this.problems].sort((a, b) => b.frequency - a.frequency);
  }

  hasProblemSlug(slug: string): boolean {
    this.ensureSeeded();
    return this.problems.some((p) => p.slug === slug);
  }

  addProblem(problem: Problem): { ok: true } | { ok: false; error: string } {
    this.ensureSeeded();
    if (this.problems.some((p) => p.slug === problem.slug)) {
      return {
        ok: false,
        error: "A question with the same links or title already exists.",
      };
    }
    this.problems.push(problem);
    return { ok: true };
  }

  getProblemsWithProgress(userId: string): ProblemWithProgress[] {
    const problems = this.getProblemsCatalog();
    return problems.map((problem) => {
      const user_problem =
        this.userProblems.get(userProblemKey(userId, problem.id)) ?? null;
      return {
        ...problem,
        user_problem,
        status: (user_problem?.status ?? "unsolved") as ProblemStatus,
      };
    });
  }

  deleteProblem(id: string): boolean {
    this.ensureSeeded();
    if (!this.problems.some(problem => problem.id === id)) return false;
    this.problems = this.problems.filter(problem => problem.id !== id);
    for (const [key, progress] of this.userProblems) {
      if (progress.problem_id === id) this.userProblems.delete(key);
    }
    this.interviewSessionProblems = this.interviewSessionProblems.filter(row => row.problem_id !== id);
    this.leaderboardEvents = this.leaderboardEvents.filter(event => event.problem_id !== id);
    for (const [userId, session] of this.revisionSessions) {
      const entries = session.entries.filter(entry => entry.id !== id);
      if (entries.length !== session.entries.length) {
        this.revisionSessions.set(userId, { version: session.version + 1, entries });
      }
    }
    return true;
  }

  upsertUserProblem(
    userId: string,
    problemId: string,
    patch: Partial<UserProblemRow> & { status: ProblemStatus }
  ) {
    const key = userProblemKey(userId, problemId);
    const existing = this.userProblems.get(key);
    const row: UserProblemRow = {
      user_id: userId,
      problem_id: problemId,
      notes: patch.notes ?? existing?.notes ?? null,
      solved_at: patch.solved_at ?? existing?.solved_at ?? null,
      ease_factor: patch.ease_factor ?? existing?.ease_factor ?? 2.5,
      interval_days: patch.interval_days ?? existing?.interval_days ?? 0,
      repetitions: patch.repetitions ?? existing?.repetitions ?? 0,
      next_review_at: patch.next_review_at ?? existing?.next_review_at ?? null,
      last_reviewed_at:
        patch.last_reviewed_at ?? existing?.last_reviewed_at ?? null,
      revision_count: patch.revision_count ?? existing?.revision_count ?? 0,
      daily_revision_count:
        patch.daily_revision_count ?? existing?.daily_revision_count ?? 0,
      last_revised_at:
        patch.last_revised_at ?? existing?.last_revised_at ?? null,
      last_solve_seconds:
        patch.last_solve_seconds ?? existing?.last_solve_seconds ?? null,
      best_solve_seconds:
        patch.best_solve_seconds ?? existing?.best_solve_seconds ?? null,
      is_favorite: patch.is_favorite ?? existing?.is_favorite ?? false,
      status: patch.status,
    };
    this.userProblems.set(key, row);
    return row;
  }

  setProblemFavorite(userId: string, problemId: string, favorite: boolean) {
    const existing = this.userProblems.get(userProblemKey(userId, problemId));
    this.upsertUserProblem(userId, problemId, {
      status: (existing?.status ?? "unsolved") as ProblemStatus,
      is_favorite: favorite,
    });
  }

  expireStaleInterviewSessions(userId: string) {
    const now = Date.now();
    for (const session of this.interviewSessions) {
      if (
        session.user_id === userId &&
        session.status === "active" &&
        new Date(session.ends_at).getTime() <= now
      ) {
        session.status = "completed";
      }
    }
  }

  completeActiveSessions(userId: string, status: InterviewSessionStatus = "completed") {
    for (const session of this.interviewSessions) {
      if (session.user_id === userId && session.status === "active") {
        session.status = status;
      }
    }
  }

  getActiveInterviewSession(userId: string): InterviewSession | null {
    this.expireStaleInterviewSessions(userId);
    return (
      this.interviewSessions
        .filter((s) => s.user_id === userId && s.status === "active")
        .sort(
          (a, b) =>
            new Date(b.started_at).getTime() - new Date(a.started_at).getTime()
        )[0] ?? null
    );
  }

  getInterviewSessions(userId: string, limit = 10): InterviewSession[] {
    return this.interviewSessions
      .filter((s) => s.user_id === userId)
      .sort(
        (a, b) =>
          new Date(b.started_at).getTime() - new Date(a.started_at).getTime()
      )
      .slice(0, limit);
  }

  getInterviewSessionProblems(sessionIds: string[]) {
    return this.interviewSessionProblems.filter((sp) =>
      sessionIds.includes(sp.session_id)
    );
  }

  getInterviewSession(userId: string, sessionId: string) {
    const session = this.interviewSessions.find(
      (s) => s.id === sessionId && s.user_id === userId
    );
    if (!session) return null;

    if (
      session.status === "active" &&
      new Date(session.ends_at).getTime() <= Date.now()
    ) {
      this.expireStaleInterviewSessions(userId);
      session.status = "completed";
    }

    const rows = this.interviewSessionProblems
      .filter((sp) => sp.session_id === sessionId)
      .sort((a, b) => a.position - b.position)
      .map((sp) => ({
        ...sp,
        problem: this.problems.find((p) => p.id === sp.problem_id),
      }));

    const globalStatusByProblem = new Map<string, ProblemStatus>();
    const lastSolveByProblem = new Map<string, number | null>();
    const bestSolveByProblem = new Map<string, number | null>();
    const favoriteByProblem = new Map<string, boolean>();
    for (const row of rows) {
      const up = this.userProblems.get(userProblemKey(userId, row.problem_id));
      globalStatusByProblem.set(
        row.problem_id,
        (up?.status ?? "unsolved") as ProblemStatus
      );
      lastSolveByProblem.set(
        row.problem_id,
        up?.last_solve_seconds ?? null
      );
      bestSolveByProblem.set(
        row.problem_id,
        up?.best_solve_seconds ?? null
      );
      favoriteByProblem.set(row.problem_id, up?.is_favorite ?? false);
    }

    return {
      session,
      problems: rows.map((row) => ({
        ...row,
        global_status: globalStatusByProblem.get(row.problem_id) ?? "unsolved",
        last_solve_seconds: lastSolveByProblem.get(row.problem_id) ?? null,
        best_solve_seconds: bestSolveByProblem.get(row.problem_id) ?? null,
        is_favorite: favoriteByProblem.get(row.problem_id) ?? false,
      })),
    };
  }

  createInterviewSession(
    userId: string,
    problemIds: string[],
    forceNew: boolean,
    durationMinutes = 120
  ): string {
    this.expireStaleInterviewSessions(userId);
    if (forceNew) {
      this.completeActiveSessions(userId, "completed");
    } else {
      const active = this.getActiveInterviewSession(userId);
      if (active) return active.id;
    }

    const startedAt = new Date();
    const endsAt = new Date(
      startedAt.getTime() + durationMinutes * 60 * 1000
    );
    const session: InterviewSession = {
      id: randomUUID(),
      user_id: userId,
      started_at: startedAt.toISOString(),
      ends_at: endsAt.toISOString(),
      status: "active",
    };
    this.interviewSessions.push(session);

    problemIds.forEach((problemId, i) => {
      this.interviewSessionProblems.push({
        session_id: session.id,
        problem_id: problemId,
        position: i + 1,
        completed: false,
        notes: null,
      });
    });

    return session.id;
  }

  updateInterviewProblem(
    userId: string,
    sessionId: string,
    problemId: string,
    completed: boolean
  ) {
    const session = this.interviewSessions.find(
      (s) => s.id === sessionId && s.user_id === userId
    );
    if (!session) throw new Error("Session not found");

    const row = this.interviewSessionProblems.find(
      (sp) => sp.session_id === sessionId && sp.problem_id === problemId
    );
    if (!row) throw new Error("Problem not in session");

    this.interviewProgressRecorded ??= new Set(this.interviewSessionProblems
      .filter(sp => sp.completed).map(sp => `${sp.session_id}:${sp.problem_id}`));
    const progressKey = `${sessionId}:${problemId}`;
    if (completed && !this.interviewProgressRecorded.has(progressKey)) {
      const existing = this.userProblems.get(userProblemKey(userId, problemId));
      if (existing?.status === "solved") this.markRevised(userId, problemId);
      else this.syncSolvedFromInterview(userId, problemId);
      this.interviewProgressRecorded.add(progressKey);
    }
    row.completed = completed;
  }

  endInterviewSession(
    userId: string,
    sessionId: string,
    status: InterviewSessionStatus
  ) {
    const session = this.interviewSessions.find(
      (s) => s.id === sessionId && s.user_id === userId
    );
    if (!session) throw new Error("Session not found");
    session.status = status;
    return this.interviewSessionProblems.filter(
      (sp) => sp.session_id === sessionId && sp.completed
    );
  }

  getDailyRevisions(
    userId: string,
    limit: number,
    options: Omit<RevisionQueueOptions, "limit"> = {}
  ): ProblemWithProgress[] {
    return selectRevisionQueue(this.getProblemsWithProgress(userId), {
      limit,
      ...options,
    });
  }

  markRevised(userId: string, problemId: string) {
    const key = userProblemKey(userId, problemId);
    const existing = this.userProblems.get(key);
    if (!existing || existing.status !== "solved") {
      throw new Error("Only solved problems can be revised");
    }
    const now = new Date().toISOString();
    const next = {
      ...existing,
      revision_count: (existing.revision_count ?? 0) + 1,
      daily_revision_count:
        (isPracticeToday(existing.last_revised_at)
          ? existing.daily_revision_count ?? 1
          : 0) + 1,
      last_revised_at: now,
    };
    this.userProblems.set(key, next);
    this.awardRevision(userId, problemId, next.revision_count);
    return next.revision_count;
  }

  awardSolve(userId: string, problemId: string, at = new Date()): number {
    return this.recordLeaderboardEvent(userId, problemId, "solve", null, at);
  }

  awardRevision(
    userId: string,
    problemId: string,
    revisionNumber: number,
    at = new Date()
  ): number {
    return this.recordLeaderboardEvent(
      userId,
      problemId,
      "revision",
      revisionNumber,
      at
    );
  }

  getWeeklyLeaderboard(now = new Date()): LeaderboardEntry[] {
    const { start, end } = leaderboardWeekBounds(now);
    const totals = new Map<string, number>();
    for (const event of this.leaderboardEvents) {
      const at = new Date(event.created_at).getTime();
      if (at < start.getTime() || at >= end.getTime()) continue;
      totals.set(event.user_id, (totals.get(event.user_id) ?? 0) + event.points);
    }

    return rankLeaderboardTotals(
      [...totals.entries()].map(([user_id, points]) => ({
        user_id,
        display_name: this.leaderboardName(user_id),
        points,
      }))
    );
  }

  getLeaderboardComments(): LeaderboardComment[] {
    return this.leaderboardComments.map((comment) => ({
      ...comment,
      display_name: this.leaderboardName(comment.user_id),
    }));
  }

  addLeaderboardComment(
    userId: string,
    body: string,
    parentId: string | null,
    media: Pick<LeaderboardComment, "media_kind" | "media_url">,
  ): void {
    this.leaderboardComments.push({
      id: randomUUID(),
      user_id: userId,
      display_name: this.leaderboardName(userId),
      body,
      ...media,
      parent_id: parentId,
      created_at: new Date().toISOString(),
    });
  }

  updateLeaderboardComment(userId: string, commentId: string, body: string): boolean {
    const comment = this.leaderboardComments.find((entry) => entry.id === commentId && entry.user_id === userId);
    if (!comment || (!body && !comment.media_url)) return false;
    comment.body = body;
    return true;
  }

  getScoreActivity(userId: string, now = new Date(), period: ActivityPeriod = "month"): ScoreActivity[] {
    this.ensureSeeded();
    const { start, end } = activityBounds(now, period);
    const problems = new Map(this.problems.map((problem) => [problem.id, problem]));
    return this.leaderboardEvents
      .filter((event) => event.user_id === userId &&
        new Date(event.created_at) >= start && new Date(event.created_at) < end)
      .map((event) => ({
        id: event.id ?? `${event.problem_id}:${event.event_type}:${event.revision_number ?? "solve"}`,
        problem_id: event.problem_id,
        difficulty: event.difficulty ?? problems.get(event.problem_id)?.difficulty ?? "MEDIUM",
        event_type: event.event_type, revision_number: event.revision_number,
        points: event.points, created_at: event.created_at,
        problem_title: problems.get(event.problem_id)?.title ?? "Unavailable question",
      }))
      .sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id));
  }

  deleteScoreActivity(userId: string, eventId: string): void {
    this.leaderboardEvents = this.leaderboardEvents.filter(
      (event) => event.id !== eventId || event.user_id !== userId
    );
  }

  private leaderboardName(userId: string): string {
    if (userId === LOCAL_ADMIN.id) {
      return this.displayName;
    }
    return "Player";
  }

  private recordLeaderboardEvent(
    userId: string,
    problemId: string,
    eventType: LeaderboardEventType,
    revisionNumber: number | null,
    at: Date
  ): number {
    this.ensureSeeded();
    const problem = this.problems.find((item) => item.id === problemId);
    if (!problem) return 0;

    const points = leaderboardPoints(
      problem.difficulty,
      eventType,
      revisionNumber ?? undefined
    );
    if (points <= 0) return 0;

    const duplicate = this.leaderboardEvents.some((event) => {
      if (event.user_id !== userId || event.problem_id !== problemId) return false;
      if (eventType === "solve") return event.event_type === "solve";
      return (
        event.event_type === "revision" &&
        event.revision_number === revisionNumber
      );
    });
    const identity = `${userId}:${problemId}:${eventType}:${revisionNumber ?? 0}`;
    if (duplicate || this.awardIdentities.has(identity)) return 0;
    this.awardIdentities.add(identity);

    this.leaderboardEvents.push({
      id: randomUUID(),
      user_id: userId,
      problem_id: problemId,
      difficulty: problem.difficulty,
      event_type: eventType,
      points,
      revision_number: revisionNumber,
      created_at: at.toISOString(),
    });
    return points;
  }

  saveSolveSeconds(userId: string, problemId: string, seconds: number): number {
    const key = userProblemKey(userId, problemId);
    const existing = this.userProblems.get(key);
    const existingBest = existing?.best_solve_seconds ?? null;
    const bestSeconds =
      existingBest != null ? Math.min(existingBest, seconds) : seconds;
    this.upsertUserProblem(userId, problemId, {
      status: (existing?.status ?? "unsolved") as ProblemStatus,
      last_solve_seconds: seconds,
      best_solve_seconds: bestSeconds,
    });
    return bestSeconds;
  }

  syncSolvedFromInterview(userId: string, problemId: string) {
    const existing = this.userProblems.get(userProblemKey(userId, problemId));
    if (existing?.status === "solved") return;

    const now = new Date().toISOString();
    const srs = initialSrsOnSolve();
    this.upsertUserProblem(userId, problemId, {
      status: "solved",
      solved_at: now,
      ease_factor: srs.ease_factor,
      interval_days: srs.interval_days,
      repetitions: srs.repetitions,
      next_review_at: srs.next_review_at.toISOString(),
    });
    this.awardSolve(userId, problemId);
  }
}

const globalForMemory = globalThis as unknown as {
  __googleDsaMemoryStore?: MemoryStore;
};

export function getMemoryStore(): MemoryStore {
  if (!globalForMemory.__googleDsaMemoryStore) {
    globalForMemory.__googleDsaMemoryStore = new MemoryStore();
  } else if (process.env.NODE_ENV === "development") {
    // Fast Refresh retains the data instance; use the current module's methods.
    Object.setPrototypeOf(globalForMemory.__googleDsaMemoryStore, MemoryStore.prototype);
  }
  return globalForMemory.__googleDsaMemoryStore;
}

export function getLocalUserId(): string {
  return LOCAL_ADMIN.id;
}

export function computeInterviewSummaries(
  sessions: InterviewSession[],
  sessionProblems: InterviewSessionProblem[],
  problems: Problem[]
) {
  const problemById = new Map(problems.map((p) => [p.id, p]));

  return sessions.map((session) => {
    const rows = sessionProblems.filter((sp) => sp.session_id === session.id);
    const byDifficulty: Record<Difficulty, { solved: number; total: number }> =
      {
        EASY: { solved: 0, total: 0 },
        MEDIUM: { solved: 0, total: 0 },
        HARD: { solved: 0, total: 0 },
      };
    let totalSolved = 0;
    const problemTitles: string[] = [];

    for (const row of rows) {
      const problem = problemById.get(row.problem_id);
      if (!problem) continue;
      problemTitles.push(problem.title);
      byDifficulty[problem.difficulty].total += 1;
      if (row.completed) {
        byDifficulty[problem.difficulty].solved += 1;
        totalSolved += 1;
      }
    }

    return {
      session,
      totalProblems: rows.length,
      totalSolved,
      byDifficulty,
      problemTitles,
    };
  });
}
