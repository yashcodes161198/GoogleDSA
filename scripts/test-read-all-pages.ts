import assert from "node:assert/strict";
import { readAllPages, READ_PAGE_SIZE } from "../lib/read-all-pages";

async function main() {
  const source = Array.from({ length: 1205 }, (_, index) => ({ id: index + 1 }));
  for (const cap of [READ_PAGE_SIZE, 137, 1000]) {
    const calls: (number | null)[] = [];
    const result = await readAllPages(async after => {
      calls.push(after);
      return { data: source.filter(row => after === null || row.id > after).slice(0, Math.min(cap, READ_PAGE_SIZE)), error: null };
    }, row => row.id);
    assert.deepEqual(result, source);
    assert.equal(new Set(result.map(row => row.id)).size, 1205);
    assert.equal(calls.at(-1), 1205, "an empty page proves completion even below the requested cap");

    const countedCalls: (number | null)[] = [];
    const countedResult = await readAllPages(async after => {
      countedCalls.push(after);
      const remaining = source.filter(row => after === null || row.id > after);
      return { data: remaining.slice(0, Math.min(cap, READ_PAGE_SIZE)), count: remaining.length, error: null };
    }, row => row.id);
    assert.deepEqual(countedResult, source);
    assert.equal(countedCalls.length, Math.ceil(source.length / Math.min(cap, READ_PAGE_SIZE)),
      "exact count avoids the trailing empty-page round trip");
  }
  let smallCalls = 0;
  const small = await readAllPages(async () => {
    smallCalls++;
    return { data: [{ id: 1 }, { id: 2 }, { id: 3 }], count: 3, error: null };
  }, row => row.id);
  assert.equal(small.length, 3);
  assert.equal(smallCalls, 1, "single-page exact count completes in one request");
  await assert.rejects(readAllPages(async after => ({ data: after === null ? [{ id: 1 }] : null, error: after === null ? null : new Error("page failed") }), row => row.id), /page failed/);
  await assert.rejects(readAllPages(async () => ({ data: [{ id: 1 }], error: null }), row => row.id), /did not advance/);
  console.log("Complete reads passed: 1,205 rows, lower service caps, exact-count termination, no duplicates, failed later page, nonadvancing cursor");
}
main().catch(error => { console.error(error); process.exitCode = 1; });
