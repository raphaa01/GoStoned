import type { MoveAnalysis, MoveClassification } from "./types";

export const REVIEW_CLASSIFICATIONS: readonly MoveClassification[] = [
  "brilliant", "great", "best", "excellent", "good", "inaccuracy", "mistake", "blunder",
];

const MAX_REVIEW_STEP = 8;

export function isKeyReviewMove(move: MoveAnalysis): boolean {
  const [best, second] = move.alternatives;
  if (!move.classification) return false;
  // Phone reviews have a smaller search budget. Stop on large losses supported
  // by a searched alternative, while the UI retains the provisional grade.
  if (move.provisional) {
    return (best?.visits ?? 0) >= 8 && (move.scoreLoss ?? 0) >= 5
      && ((move.scoreLoss ?? 0) >= 8 || (move.winrateLoss ?? 0) >= 0.15);
  }
  if (move.classification === "brilliant" || move.classification === "mistake" || move.classification === "blunder") return true;
  return move.classification === "best" && Boolean(best && second
    && best.scoreLead - second.scoreLead >= 2 && best.winrate - second.winrate >= 0.08);
}

export function nextReviewMove(moves: readonly MoveAnalysis[], selectedMove: number): number {
  const limit = Math.min(selectedMove + MAX_REVIEW_STEP, moves.length);
  // Stop at the edge of a preview so it remains possible to review it as it arrives.
  const next = moves.slice(selectedMove, limit).find(isKeyReviewMove);
  return next?.moveNumber ?? limit;
}

export function reviewPlayerSummary(moves: readonly MoveAnalysis[], color: "black" | "white") {
  const counts = Object.fromEntries(REVIEW_CLASSIFICATIONS.map((label) => [label, 0])) as Record<MoveClassification, number>;
  let totalAccuracy = 0;
  let evaluatedMoves = 0;
  const playerMoves = moves.filter((move) => move.color === color);
  for (const move of playerMoves) {
    if (move.classification) counts[move.classification] += 1;
    if (move.scoreLoss === null || move.winrateLoss === null
      || !Number.isFinite(move.scoreLoss) || !Number.isFinite(move.winrateLoss)) continue;
    totalAccuracy += 100 * Math.exp(-Math.max(Math.max(0, move.scoreLoss) / 6, Math.max(0, move.winrateLoss) * 4));
    evaluatedMoves += 1;
  }
  return { counts, accuracy: evaluatedMoves ? totalAccuracy / evaluatedMoves : null, evaluatedMoves,
    preliminary: playerMoves.some((move) => move.provisional || move.classification === null) };
}
