import { deriveGoRank, formatGoRank, ratingForKyu } from "@/lib/rating/rankPolicy";
import type { Locale } from "@/lib/i18n/config";

export const INITIAL_PUZZLE_RATING = 1500;
const PUZZLE_RANK_OFFSET = INITIAL_PUZZLE_RATING - ratingForKyu(20);

export function initialPuzzleDifficulty(kyu: number): number {
  return ratingForKyu(kyu) + PUZZLE_RANK_OFFSET;
}

export function puzzleRankLabel(rating: number, locale: Locale): string {
  return formatGoRank(deriveGoRank(rating - PUZZLE_RANK_OFFSET), locale === "de" ? "de" : "en");
}

export function puzzleRatingLabel(locale: Locale): string {
  return locale === "de" ? "Puzzle-Elo" : "Puzzle Elo";
}

export function puzzleRatingChange(player: number, puzzle: number, games: number, solved: boolean): number {
  const expected = 1 / (1 + 10 ** ((puzzle - player) / 400));
  const weight = Math.max(4, 20 / Math.sqrt(1 + games / 12));
  const change = Math.max(1, Math.round(weight * (solved ? 1 - expected : expected)));
  return solved ? change : -change;
}
