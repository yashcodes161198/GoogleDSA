import assert from "node:assert/strict";
import { ProblemTimerStore } from "../lib/problem-timer-store";
import type { SaveProblemSolveTimeResult } from "../app/actions";

async function main() {
  let clock = 10_000;
  const savedCalls: Array<{ problemId: string; seconds: number }> = [];
  let nextResult: SaveProblemSolveTimeResult = { ok: true, bestSeconds: 45 };

  const store = new ProblemTimerStore(
    { a: 60, b: null, c: 30 },
    async (problemId, seconds) => {
      savedCalls.push({ problemId, seconds });
      return nextResult;
    },
    () => clock,
  );

  let aCalls = 0;
  let bCalls = 0;
  let cCalls = 0;
  const unsubA = store.subscribe("a", () => aCalls++);
  const unsubB = store.subscribe("b", () => bCalls++);
  const unsubC = store.subscribe("c", () => cCalls++);

  const snapA0 = store.getSnapshot("a");
  const snapB0 = store.getSnapshot("b");
  assert.equal(snapA0.bestSavedSeconds, 60);
  assert.equal(snapB0.bestSavedSeconds, null);
  assert.equal(store.getSnapshot("a"), snapA0, "snapshot reference stays stable when unchanged");

  // Starting timer A notifies ONLY A (never B or C).
  store.start("a");
  assert.equal(aCalls, 1);
  assert.equal(bCalls, 0);
  assert.equal(cCalls, 0);
  assert.equal(store.getSnapshot("a").running, true);
  assert.equal(store.getSnapshot("a").startedAt, 10_000);

  // Elapsed time advances without mutating store or notifying any listeners.
  clock += 45_000;
  assert.equal(store.getDisplayMs("a"), 45_000);
  assert.equal(aCalls, 1, "clock progression does not fire store notifications");
  assert.equal(bCalls, 0);
  assert.equal(cCalls, 0);

  // Starting timer B stops & persists timer A, notifying A and B, never C.
  store.start("b");
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(store.getSnapshot("a").running, false);
  assert.equal(store.getSnapshot("a").elapsedMs, 45_000);
  assert.equal(store.getSnapshot("a").bestSavedSeconds, 45);
  assert.equal(store.getSnapshot("b").running, true);
  assert.equal(cCalls, 0, "unrelated problem C is never notified");
  assert.deepEqual(savedCalls, [{ problemId: "a", seconds: 45 }]);

  // syncInitialBest only notifies problems whose effective best changed.
  const prevACalls = aCalls;
  const prevBCalls = bCalls;
  store.syncInitialBest({ a: 60, b: null, c: 25 });
  assert.equal(aCalls, prevACalls, "unchanged problem A is not notified on syncInitialBest");
  assert.equal(bCalls, prevBCalls, "unchanged problem B is not notified on syncInitialBest");
  assert.equal(cCalls, 1, "changed problem C is notified on syncInitialBest");
  assert.equal(store.getSnapshot("c").bestSavedSeconds, 25);

  // Refresh with slower initial best keeps faster locally saved best via Math.min.
  store.syncInitialBest({ a: 90, b: null, c: 25 });
  assert.equal(store.getSnapshot("a").bestSavedSeconds, 45);
  assert.equal(aCalls, prevACalls, "unchanged effective best does not notify A");

  // Save failure sets saveError only on that problem; retry clears it.
  clock += 12_000;
  nextResult = { ok: false, error: "Network down" };
  await store.stopAndPersist("b");
  assert.equal(store.getSnapshot("b").saveError, "Network down");
  assert.equal(store.getSnapshot("a").saveError, null);
  assert.equal(cCalls, 1);

  nextResult = { ok: true, bestSeconds: 12 };
  await store.stopAndPersist("b");
  assert.equal(store.getSnapshot("b").saveError, null);
  assert.equal(store.getSnapshot("b").bestSavedSeconds, 12);

  // Reset clears elapsed time and running state without touching other timers.
  store.reset("b");
  assert.equal(store.getSnapshot("b").elapsedMs, 0);
  assert.equal(store.getSnapshot("b").running, false);
  assert.equal(store.getSnapshot("a").elapsedMs, 45_000);
  assert.equal(cCalls, 1);

  unsubA();
  unsubB();
  unsubC();
  console.log("ProblemTimerStore isolation, persistence, and sync tests passed");
}

void main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
