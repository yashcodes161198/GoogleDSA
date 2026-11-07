import assert from "node:assert/strict";
import {
  DEFAULT_INTERVIEW_CONFIG,
  getInterviewProblemCount,
  validateInterviewConfig,
} from "../lib/interview/config";
import { selectChosenInterviewProblems } from "../lib/interview/selectProblems";
import { getMemoryStore, getLocalUserId } from "../lib/memory/store";

const store = getMemoryStore();
const userId = getLocalUserId();
const catalog = store.getProblemsWithProgress(userId);
const ids = catalog
  .slice(0, 25)
  .map((p) => p.id)
  .reverse();
const config = {
  ...DEFAULT_INTERVIEW_CONFIG,
  selectedProblemIds: ids,
  durationMinutes: 45,
};
assert.equal(
  validateInterviewConfig(config),
  null,
  "picked interviews accept more than 20 questions",
);
assert.equal(getInterviewProblemCount(config), 25);
assert.ok(validateInterviewConfig({ ...config, selectedProblemIds: [] }));
assert.ok(
  validateInterviewConfig({ ...config, selectedProblemIds: [ids[0], ids[0]] }),
);
assert.ok(validateInterviewConfig({ ...config, selectedProblemIds: [""] }));
assert.ok(validateInterviewConfig({ ...config, durationMinutes: 0 }));
assert.throws(
  () => selectChosenInterviewProblems(catalog, ["missing-question"]),
  /no longer available/,
);
const selected = selectChosenInterviewProblems(catalog, ids);
assert.deepEqual(
  selected.map((p) => p.id),
  ids,
  "manual selection preserves the supplied order",
);
const sessionId = store.createInterviewSession(
  userId,
  selected.map((p) => p.id),
  true,
  config.durationMinutes,
);
const session = store.getInterviewSession(userId, sessionId)!;
assert.deepEqual(
  session.problems.map((p) => p.problem_id),
  ids,
  "the session uses precisely the picked questions",
);
assert.equal(
  (new Date(session.session.ends_at).getTime() -
    new Date(session.session.started_at).getTime()) /
    60000,
  45,
);
for (const status of ["completed", "abandoned", "active"] as const) {
  session.session.ends_at = new Date(Date.now() - 1000).toISOString();
  session.session.status = status;
  for (const completed of [true, false, true]) {
    store.updateInterviewProblem(userId, sessionId, ids[0], completed);
    assert.equal(store.getInterviewSession(userId, sessionId)!.problems[0].completed, completed);
  }
  assert.throws(() => store.updateInterviewProblem("another-user", sessionId, ids[0], true), /Session not found/);
  assert.throws(() => store.updateInterviewProblem(userId, sessionId, "missing-question", true), /Problem not in session/);
}
const progress = () => store.getProblemsWithProgress(userId).find(p => p.id === ids[0])!.user_problem!;
const solvedAt = progress().solved_at;
assert.equal(progress().status, "solved");
assert.equal(progress().revision_count, 0, "first solve and rechecking the same interview are not revisions");
assert.equal(store.leaderboardEvents.filter(e => e.problem_id === ids[0]).length, 1);
for (const expectedRevision of [1, 2]) {
  const nextSession = store.createInterviewSession(userId, [ids[0]], true, 45);
  assert.equal(store.getInterviewSession(userId, nextSession)!.problems[0].completed, false);
  store.updateInterviewProblem(userId, nextSession, ids[0], false);
  assert.equal(progress().revision_count, expectedRevision - 1, "unchecking awards no progress");
  store.updateInterviewProblem(userId, nextSession, ids[0], true);
  assert.equal(progress().revision_count, expectedRevision);
  assert.equal(progress().daily_revision_count, expectedRevision);
  assert.ok(progress().last_revised_at);
  assert.equal(progress().solved_at, solvedAt, "a revision preserves the original solve date");
  for (const checked of [true, false, true]) store.updateInterviewProblem(userId, nextSession, ids[0], checked);
  for (const row of store.endInterviewSession(userId, nextSession, "completed")) {
    store.syncSolvedFromInterview(userId, row.problem_id);
  }
  assert.equal(progress().revision_count, expectedRevision, "rechecks and session end do not add revisions");
  assert.equal(store.leaderboardEvents.filter(e => e.problem_id === ids[0]).length, expectedRevision + 1);
}
console.log("Picked interviews: ordering, completion after session end, solve -> revision 1 -> revision 2, and single credit per session passed");
