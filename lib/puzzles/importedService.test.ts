import assert from "node:assert/strict";
import test from "node:test";
import type { Pool, PoolClient } from "pg";
import { attemptImportedPuzzle, readImportedPuzzleHint } from "./importedService";
import { IMPORTED_PUZZLES } from "./importedCatalog";
import type { PuzzlePly } from "./types";

test("wrong branches and off-region moves fail immediately and preserve first-try history", async () => {
  const puzzle = IMPORTED_PUZZLES.find((candidate) => candidate.paths[1].line.length === 6)!;
  const wrong = puzzle.paths[1].line;
  let progress: PuzzlePly[] = [];
  let revision = 0;
  let attempts = 0;
  let solved = false;
  let firstAttemptCorrect: boolean | null = null;
  const client = {
    async query(sql: string, values: unknown[] = []) {
      if (sql.includes("SELECT puzzle_id") || sql.startsWith("SELECT variation_progress")) return {rows: attempts ? [{id:puzzle.id, variation_progress:progress, variation_revision:revision, attempt_count:attempts, solved, first_attempt_correct:firstAttemptCorrect}] : []};
      if (sql.includes("INSERT INTO puzzle_attempts")) {
        progress = JSON.parse(values[6] as string);
        solved = values[2] as boolean;
        firstAttemptCorrect ??= values[3] as boolean | null;
        attempts++; revision++;
        return {rows:[{attempt_count:attempts, variation_revision:revision, first_attempt_correct:firstAttemptCorrect, solved}]};
      }
      return {rows:[]};
    }, release() {},
  } as unknown as PoolClient;
  const previous = globalThis.goStonedDbPool;
  globalThis.goStonedDbPool = {connect:async()=>client, query:client.query.bind(client)} as unknown as Pool;
  const play = (ply: PuzzlePly) => attemptImportedPuzzle(puzzle.id, "user:test-import", {...ply, revision, action: ply.move === "pass" ? "pass" : "play"}, true);
  try {
    const correct = puzzle.paths[0].line;
    assert.equal((await play(correct[0])).outcome, "continue");
    assert.deepEqual(progress, correct.slice(0, 2));
    assert.equal(firstAttemptCorrect, null);
    const undone = await attemptImportedPuzzle(puzzle.id, "user:test-import", {x:0,y:0,revision,action:"undo"}, true);
    assert.deepEqual(undone.variationProgress, []);
    const offRegion = await attemptImportedPuzzle(puzzle.id, "user:test-import", {x:18,y:18,revision}, true);
    assert.equal(offRegion.outcome, "retry");
    assert.equal(offRegion.feedback, null);
    assert.equal(offRegion.firstAttemptCorrect, false);
    assert.deepEqual(offRegion.variationProgress, []);
    assert.equal(offRegion.variationRevision, undone.variationRevision + 1);
    const failure = await play(wrong[0]);
    assert.equal(failure.outcome, "retry");
    assert.deepEqual(failure.displayLine, wrong);
    assert.deepEqual(progress, []);
    assert.equal(firstAttemptCorrect, false);
    const hint = await readImportedPuzzleHint(puzzle.id, "user:test-import", true);
    assert.deepEqual(hint, {x:puzzle.paths[0].line[0].x,y:puzzle.paths[0].line[0].y});
    for (const ply of correct.filter((ply)=>ply.color===puzzle.toPlay)) await play(ply);
    assert.equal(solved, true);
    assert.equal(firstAttemptCorrect, false);
    await assert.rejects(attemptImportedPuzzle(puzzle.id, "user:test-import", {x:0,y:0,revision:0}, true), /puzzle changed/i);
  } finally { globalThis.goStonedDbPool=previous; }
});
