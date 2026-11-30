"use client";

import { memo, useEffect, useState } from "react";
import { PressButton } from "@/components/interior/press-depth";
import { Button } from "@/components/ui/button";
import { BestSolveTimeLabel } from "@/components/BestSolveTimeLabel";
import { formatDurationMs } from "@/lib/format-duration";
import {
  useProblemTimer,
  useProblemTimerState,
} from "@/components/ProblemTimerContext";

function ElapsedReadout({
  elapsedMs,
  running,
  startedAt,
  compact,
}: {
  elapsedMs: number;
  running: boolean;
  startedAt: number | null;
  compact: boolean;
}) {
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    if (!running || startedAt == null) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [running, startedAt]);

  const displayMs =
    running && startedAt != null && now != null
      ? elapsedMs + Math.max(0, now - startedAt)
      : elapsedMs;

  return (
    <p
      aria-label="Elapsed time"
      className={
        compact
          ? "font-mono text-base font-medium tabular-nums"
          : "font-mono text-xl font-medium tabular-nums"
      }
    >
      {formatDurationMs(displayMs)}
    </p>
  );
}

export const ProblemSolveTimer = memo(function ProblemSolveTimer({
  problemId,
  compact = false,
}: {
  problemId: string;
  compact?: boolean;
}) {
  const { start, stop, stopAndPersist, reset } = useProblemTimer();
  const { elapsedMs, running, startedAt, bestSavedSeconds, saveError } =
    useProblemTimerState(problemId);

  return (
    <div className={compact ? "min-w-0" : "practice-timer"}>
      <div
        className={
          compact
            ? "flex flex-wrap items-center gap-x-4 gap-y-2"
            : "flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
        }
      >
        <div
          className={
            compact ? "flex flex-wrap items-center gap-x-3 gap-y-1" : undefined
          }
        >
          <ElapsedReadout
            elapsedMs={elapsedMs}
            running={running}
            startedAt={startedAt}
            compact={compact}
          />
          <BestSolveTimeLabel
            seconds={bestSavedSeconds}
            className={compact ? "text-xs text-muted" : undefined}
          />
          {saveError && (
            <p className="mt-1 text-xs text-destructive" role="alert">
              {saveError}{" "}
              <PressButton
                type="button"
                className="underline"
                onClick={() => void stopAndPersist(problemId)}
              >
                Retry time save
              </PressButton>
            </p>
          )}
        </div>
        <div
          className={compact ? "flex gap-1" : "grid grid-cols-3 gap-2 sm:flex"}
        >
          <Button
            type="button"
            size="sm"
            className={compact ? "min-h-11 sm:min-h-9" : "min-h-11"}
            disabled={running}
            onClick={() => start(problemId)}
          >
            Start
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className={compact ? "min-h-11 sm:min-h-9" : "min-h-11"}
            disabled={!running}
            onClick={() => stop(problemId)}
          >
            Stop
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className={compact ? "min-h-11 sm:min-h-9" : "min-h-11"}
            onClick={() => reset(problemId)}
          >
            Reset
          </Button>
        </div>
      </div>
    </div>
  );
});
