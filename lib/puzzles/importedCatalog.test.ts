import assert from "node:assert/strict";
import test from "node:test";
import { EXPANDED_DAILY_START_DATE, IMPORTED_PUZZLES, LAB_PUZZLE_EXPORT_SUMMARY, PUZZLE_EXPORT_SUMMARY, dailyImportedPuzzle, dailyImportedPuzzleId, matchingPuzzlePaths, replayPuzzleLine } from "./importedCatalog";
import { nextUnsolvedPuzzle, orderPuzzleQueue } from "./queue";
import { initialPuzzleDifficulty } from "./rating";
import type { PuzzleView } from "./types";

test("the original catalog and 123 additions contain all 134 approved lab puzzles", () => {
  assert.equal(IMPORTED_PUZZLES.length, 184);
  assert.equal(new Set(IMPORTED_PUZZLES.map((puzzle) => puzzle.id)).size, 184);
  assert.equal(IMPORTED_PUZZLES.filter((puzzle) => puzzle.labEstimate).length, 134);
  assert.deepEqual(LAB_PUZZLE_EXPORT_SUMMARY, { approved: 134, added: 123, existing: 11 });
  assert.equal(PUZZLE_EXPORT_SUMMARY.requested, 65);
  assert.equal(PUZZLE_EXPORT_SUMMARY.skipped.length, 4);
  for (const puzzle of IMPORTED_PUZZLES) {
    assert.ok(puzzle.rankKyu >= 1 && puzzle.rankKyu <= 30);
    assert.equal(puzzle.paths[0].solved, true);
    assert.equal(puzzle.paths[1].solved, false);
    assert.equal(puzzle.paths[2].solved, false);
    for (const path of puzzle.paths) {
      const final = replayPuzzleLine(puzzle.board, path.line);
      assert.equal(final.length, 19);
      assert.deepEqual(matchingPuzzlePaths(puzzle, path.line.slice(0, 2)).includes(path), true);
      const { x, y } = puzzle.viewportOrigin ?? { x: 0, y: 0 };
      for (const ply of path.line) if (ply.move !== "pass") assert.ok(ply.x >= x && ply.x < x + puzzle.viewportSize && ply.y >= y && ply.y < y + puzzle.viewportSize, `${puzzle.id}: every move stays visible`);
      if (path.solved) assert.ok(path.line.every((ply) => ply.color !== puzzle.toPlay || ply.move !== "pass"), "puzzles must be solvable by placing stones");
      if (path.solved && puzzle.goalType === "capture") assert.ok(puzzle.target.every(({x,y}) => final[y][x] !== puzzle.targetColor), "a solved capture actually removes its target");
    }
  }
  const rescue = IMPORTED_PUZZLES.find((puzzle) => puzzle.viewportOrigin && puzzle.goal.de.startsWith("Verbinde die schwache Gruppe"));
  assert.ok(rescue?.secondaryTarget?.length);
  assert.ok(rescue.labEstimate?.elo && rescue.labEstimate.kyu === rescue.rankKyu);
});

test("daily rotation preserves earlier dates and covers the expanded catalog", () => {
  const legacy = IMPORTED_PUZZLES.slice(0, 61);
  assert.equal(dailyImportedPuzzle("2026-12-12").id, legacy[4].id);
  assert.equal(dailyImportedPuzzle("2026-10-07").id, legacy[60].id);
  const size = IMPORTED_PUZZLES.length;
  const start = Date.parse(EXPANDED_DAILY_START_DATE);
  const dates = Array.from({length: size * 2}, (_, day) => new Date(start + day * 86_400_000).toISOString().slice(0, 10));
  const selected = dates.map((date) => dailyImportedPuzzle(date).id);
  assert.equal(selected[0], IMPORTED_PUZZLES[61].id);
  assert.deepEqual(new Set(selected), new Set(IMPORTED_PUZZLES.map((puzzle) => puzzle.id)));
  assert.deepEqual(selected.slice(size), selected.slice(0, size));
  assert.equal(dailyImportedPuzzle(dates[0]).id, selected[0]);
  assert.equal(new Set(dates.map(dailyImportedPuzzleId)).size, size * 2, "each recurrence can be solved again");
  assert.equal(dailyImportedPuzzleId(dates[0]), dailyImportedPuzzleId(dates[0]));
});

test("kyu matches come first, solved puzzles are skipped, and all other ranks remain available", () => {
  const puzzles = [25, 30, 20, 30, 1].map((rankKyu, i) => ({ id: String(i), rankKyu, collectionOrder: i, solved: false } as PuzzleView));
  const queue = orderPuzzleQueue(puzzles, initialPuzzleDifficulty(30));
  assert.deepEqual(queue.map((puzzle) => puzzle.rankKyu), [30,30,25,20,1]);
  queue[0].solved = true;
  assert.equal(nextUnsolvedPuzzle(queue)?.id, queue[1].id);
  queue[1].solved = true;
  assert.equal(nextUnsolvedPuzzle(queue)?.rankKyu, 25);
  assert.equal(orderPuzzleQueue(puzzles, initialPuzzleDifficulty(1))[0].rankKyu, 1);
});
