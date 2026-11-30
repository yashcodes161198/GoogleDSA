import type { SaveProblemSolveTimeResult } from "@/app/actions";

export type TimerEntry = {
  elapsedMs: number;
  running: boolean;
  startedAt: number | null;
};

export type ProblemTimerSnapshot = {
  elapsedMs: number;
  running: boolean;
  startedAt: number | null;
  bestSavedSeconds: number | null;
  saveError: string | null;
};

export type SaveSolveTimeFn = (
  problemId: string,
  seconds: number,
) => Promise<SaveProblemSolveTimeResult>;

const DEFAULT_ENTRY: TimerEntry = {
  elapsedMs: 0,
  running: false,
  startedAt: null,
};

function normalizeInitialBest(
  initial: Record<string, number | null | undefined>,
): Map<string, number> {
  const map = new Map<string, number>();
  for (const [id, seconds] of Object.entries(initial)) {
    if (seconds != null && seconds > 0) map.set(id, seconds);
  }
  return map;
}

export class ProblemTimerStore {
  private timers = new Map<string, TimerEntry>();
  private savedBestSeconds = new Map<string, number>();
  private initialBestSeconds: Map<string, number>;
  private saveErrors = new Map<string, string>();
  private snapshots = new Map<string, ProblemTimerSnapshot>();
  private listeners = new Map<string, Set<() => void>>();
  private activeId: string | null = null;
  private saveTimeFn: SaveSolveTimeFn;
  private now: () => number;

  constructor(
    initialBestSolve: Record<string, number | null | undefined>,
    saveTimeFn: SaveSolveTimeFn,
    now: () => number = Date.now,
  ) {
    this.initialBestSeconds = normalizeInitialBest(initialBestSolve);
    this.saveTimeFn = saveTimeFn;
    this.now = now;
  }

  setSaveTime(saveTimeFn: SaveSolveTimeFn) {
    this.saveTimeFn = saveTimeFn;
  }

  syncInitialBest(initialBestSolve: Record<string, number | null | undefined>) {
    const next = normalizeInitialBest(initialBestSolve);
    const affected = new Set<string>();
    for (const [id, value] of next) {
      if (this.initialBestSeconds.get(id) !== value) affected.add(id);
    }
    for (const id of this.initialBestSeconds.keys()) {
      if (!next.has(id)) affected.add(id);
    }
    if (affected.size === 0) return;

    this.initialBestSeconds = next;
    for (const id of affected) {
      this.refreshSnapshot(id);
    }
  }

  private computeBestSavedSeconds(problemId: string): number | null {
    const saved = this.savedBestSeconds.get(problemId);
    const refreshed = this.initialBestSeconds.get(problemId);
    if (saved == null) return refreshed ?? null;
    return refreshed == null ? saved : Math.min(saved, refreshed);
  }

  private buildSnapshot(problemId: string): ProblemTimerSnapshot {
    const entry = this.timers.get(problemId) ?? DEFAULT_ENTRY;
    return {
      elapsedMs: entry.elapsedMs,
      running: entry.running,
      startedAt: entry.startedAt,
      bestSavedSeconds: this.computeBestSavedSeconds(problemId),
      saveError: this.saveErrors.get(problemId) ?? null,
    };
  }

  private refreshSnapshot(problemId: string) {
    const prev = this.snapshots.get(problemId);
    const next = this.buildSnapshot(problemId);
    if (
      prev &&
      prev.elapsedMs === next.elapsedMs &&
      prev.running === next.running &&
      prev.startedAt === next.startedAt &&
      prev.bestSavedSeconds === next.bestSavedSeconds &&
      prev.saveError === next.saveError
    ) {
      return;
    }
    this.snapshots.set(problemId, next);
    const set = this.listeners.get(problemId);
    if (!set) return;
    for (const listener of set) {
      listener();
    }
  }

  getSnapshot = (problemId: string): ProblemTimerSnapshot => {
    let snapshot = this.snapshots.get(problemId);
    if (!snapshot) {
      snapshot = this.buildSnapshot(problemId);
      this.snapshots.set(problemId, snapshot);
    }
    return snapshot;
  };

  subscribe = (problemId: string, listener: () => void): (() => void) => {
    let set = this.listeners.get(problemId);
    if (!set) {
      set = new Set();
      this.listeners.set(problemId, set);
    }
    set.add(listener);
    return () => {
      const current = this.listeners.get(problemId);
      if (!current) return;
      current.delete(listener);
      if (current.size === 0) {
        this.listeners.delete(problemId);
      }
    };
  };

  getDisplayMs = (problemId: string): number => {
    const entry = this.timers.get(problemId) ?? DEFAULT_ENTRY;
    if (!entry.running || entry.startedAt == null) return entry.elapsedMs;
    return entry.elapsedMs + Math.max(0, this.now() - entry.startedAt);
  };

  getBestSavedSeconds = (problemId: string): number | null =>
    this.computeBestSavedSeconds(problemId);

  getSaveError = (problemId: string): string | null =>
    this.saveErrors.get(problemId) ?? null;

  isRunning = (problemId: string): boolean =>
    this.timers.get(problemId)?.running ?? false;

  private async persist(problemId: string, seconds: number): Promise<boolean> {
    let result: SaveProblemSolveTimeResult;
    try {
      result = await this.saveTimeFn(problemId, seconds);
    } catch {
      result = {
        ok: false,
        error: "Could not save solve time. Please try again.",
      };
    }

    if (!result.ok) {
      this.saveErrors.set(problemId, result.error);
      this.refreshSnapshot(problemId);
      return false;
    }

    this.saveErrors.delete(problemId);
    this.savedBestSeconds.set(problemId, result.bestSeconds);
    this.refreshSnapshot(problemId);
    return true;
  }

  stop = async (problemId: string, persistTime = true): Promise<void> => {
    const entry = this.timers.get(problemId);
    if (!entry) return;

    const totalMs =
      entry.running && entry.startedAt != null
        ? entry.elapsedMs + Math.max(0, this.now() - entry.startedAt)
        : entry.elapsedMs;
    const seconds = Math.round(totalMs / 1000);

    this.timers.set(problemId, {
      elapsedMs: totalMs,
      running: false,
      startedAt: null,
    });
    if (this.activeId === problemId) {
      this.activeId = null;
    }
    this.refreshSnapshot(problemId);

    if (persistTime && seconds > 0) {
      await this.persist(problemId, seconds);
    }
  };

  start = (problemId: string): void => {
    const active = this.activeId;
    if (active === problemId && this.timers.get(problemId)?.running) return;
    if (active && active !== problemId) {
      void this.stop(active, true);
    }

    this.activeId = problemId;
    const prevElapsed = this.timers.get(problemId)?.elapsedMs ?? 0;
    this.timers.set(problemId, {
      elapsedMs: prevElapsed,
      running: true,
      startedAt: this.now(),
    });
    this.refreshSnapshot(problemId);
  };

  reset = (problemId: string): void => {
    if (this.activeId === problemId) {
      this.activeId = null;
    }
    this.timers.set(problemId, {
      elapsedMs: 0,
      running: false,
      startedAt: null,
    });
    this.refreshSnapshot(problemId);
  };

  stopAndPersist = async (problemId: string): Promise<void> => {
    await this.stop(problemId, true);
  };

  onLeetCodeClick = (problemId: string): void => {
    this.start(problemId);
  };
}
