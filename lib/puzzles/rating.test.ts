import assert from "node:assert/strict";
import test from "node:test";
import { orderPuzzleQueue } from "./queue";
import { INITIAL_PUZZLE_RATING, initialPuzzleDifficulty, puzzleRankLabel, puzzleRatingChange } from "./rating";
import type { PuzzleView } from "./types";

test("an equally rated first result transfers ten points between player and puzzle", () => {
  assert.equal(puzzleRatingChange(1500, 1500, 0, true), 10);
  assert.equal(puzzleRatingChange(1500, 1500, 0, false), -10);
  assert.ok(puzzleRatingChange(1500, 1700, 0, true) > 10);
  assert.ok(puzzleRatingChange(1500, 1300, 0, false) < -10);
  assert.ok(puzzleRatingChange(1500, 1500, 60, true) < 10);
  assert.ok(puzzleRatingChange(1500, 1500, 60, false) > -10);
});

test("recommendations use the current puzzle rating and the puzzle-specific Kyu scale", () => {
  assert.equal(initialPuzzleDifficulty(20), INITIAL_PUZZLE_RATING);
  assert.equal(puzzleRankLabel(INITIAL_PUZZLE_RATING, "de"), "20. Kyu");
  const puzzles = [
    { id: "originally-close", rankKyu: 20, puzzleRating: 1630, collectionOrder: 1 },
    { id: "adjusted", rankKyu: 17, puzzleRating: 1510, collectionOrder: 2 },
    { id: "new", rankKyu: 18, collectionOrder: 3 },
  ] as PuzzleView[];
  assert.deepEqual(orderPuzzleQueue(puzzles, 1500).map(puzzle => puzzle.id), ["adjusted", "new", "originally-close"]);
});
