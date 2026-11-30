"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import { saveProblemSolveTime, type SaveProblemSolveTimeResult } from "@/app/actions";
import {
  ProblemTimerStore,
  type ProblemTimerSnapshot,
} from "@/lib/problem-timer-store";

type ProblemTimerContextValue = {
  store: ProblemTimerStore;
  getDisplayMs: (problemId: string) => number;
  getBestSavedSeconds: (problemId: string) => number | null;
  getSaveError: (problemId: string) => string | null;
  isRunning: (problemId: string) => boolean;
  start: (problemId: string) => void;
  stop: (problemId: string) => void;
  stopAndPersist: (problemId: string) => Promise<void>;
  reset: (problemId: string) => void;
  onLeetCodeClick: (problemId: string) => void;
};

const ProblemTimerContext = createContext<ProblemTimerContextValue | null>(null);

export function ProblemTimerProvider({
  children,
  initialBestSolve,
  saveTime = saveProblemSolveTime,
}: {
  children: React.ReactNode;
  initialBestSolve: Record<string, number | null | undefined>;
  saveTime?: (
    problemId: string,
    seconds: number,
  ) => Promise<SaveProblemSolveTimeResult>;
}) {
  const [store] = useState(
    () => new ProblemTimerStore(initialBestSolve, saveTime),
  );

  useEffect(() => {
    store.setSaveTime(saveTime);
  }, [store, saveTime]);

  useEffect(() => {
    store.syncInitialBest(initialBestSolve);
  }, [store, initialBestSolve]);

  const value = useMemo<ProblemTimerContextValue>(
    () => ({
      store,
      getDisplayMs: store.getDisplayMs,
      getBestSavedSeconds: store.getBestSavedSeconds,
      getSaveError: store.getSaveError,
      isRunning: store.isRunning,
      start: store.start,
      stop: (problemId) => {
        void store.stop(problemId, true);
      },
      stopAndPersist: store.stopAndPersist,
      reset: store.reset,
      onLeetCodeClick: store.onLeetCodeClick,
    }),
    [store],
  );

  return (
    <ProblemTimerContext.Provider value={value}>
      {children}
    </ProblemTimerContext.Provider>
  );
}

export function useProblemTimer() {
  const ctx = useContext(ProblemTimerContext);
  if (!ctx) {
    throw new Error("useProblemTimer must be used within ProblemTimerProvider");
  }
  return ctx;
}

export function useProblemTimerState(problemId: string): ProblemTimerSnapshot {
  const { store } = useProblemTimer();
  const subscribe = useCallback(
    (listener: () => void) => store.subscribe(problemId, listener),
    [store, problemId],
  );
  const getSnapshot = useCallback(
    () => store.getSnapshot(problemId),
    [store, problemId],
  );
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
