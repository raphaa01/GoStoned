import type { PuzzleView } from "./types";
import { initialPuzzleDifficulty } from "./rating";

export function orderPuzzleQueue(puzzles: readonly PuzzleView[], rating: number): PuzzleView[] {
  const distance = (puzzle: PuzzleView) => Math.abs((puzzle.puzzleRating ?? initialPuzzleDifficulty(puzzle.rankKyu ?? 30)) - rating);
  return [...puzzles].sort((a, b) => distance(a) - distance(b)
    || (a.collectionOrder ?? 0) - (b.collectionOrder ?? 0) || a.id.localeCompare(b.id));
}

export function nextUnsolvedPuzzle(puzzles: readonly PuzzleView[], currentId?: string): PuzzleView | null {
  return puzzles.find((puzzle) => !puzzle.solved && puzzle.id !== currentId) ?? puzzles.find((puzzle) => puzzle.id !== currentId) ?? puzzles[0] ?? null;
}
