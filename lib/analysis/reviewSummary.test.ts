import assert from "node:assert/strict";
import test from "node:test";
import { isKeyReviewMove, nextReviewMove, reviewPlayerSummary } from "./reviewSummary";
import type { MoveAnalysis } from "./types";

function move(overrides: Partial<MoveAnalysis> = {}): MoveAnalysis {
  return { moveNumber: 1, color: "black", playedMove: "C3", classification: "best", winrateBefore: 0.5,
    winrateAfter: 0.5, winrateLoss: 0, scoreLeadBefore: 0, scoreLeadAfter: 0, scoreLoss: 0,
    bestMove: "C3", alternatives: [], explanation: { en: "", de: "", fr: "", es: "", zh: "", ja: "", ko: "" }, ...overrides };
}

test("accuracy and highlights are per player, bounded, and penalize increasing losses", () => {
  const moves = [move({ classification: "brilliant" }), move({ color: "white", classification: "blunder", scoreLoss: 10, winrateLoss: 0.4 })];
  const black = reviewPlayerSummary(moves, "black");
  const white = reviewPlayerSummary(moves, "white");
  assert.equal(black.accuracy, 100);
  assert.equal(black.counts.brilliant, 1);
  assert.equal(black.counts.blunder, 0);
  assert.equal(white.counts.blunder, 1);
  assert.ok(white.accuracy !== null && white.accuracy < 20 && white.accuracy >= 0);
  const smallerLoss = reviewPlayerSummary([move({ scoreLoss: 2 })], "black");
  assert.ok(smallerLoss.accuracy !== null && smallerLoss.accuracy > white.accuracy);
});

test("missing evaluations do not invent accuracy or classifications and previews stay preliminary", () => {
  const missing = reviewPlayerSummary([move({ classification: null, scoreLoss: null, winrateLoss: null })], "black");
  assert.equal(missing.accuracy, null);
  assert.equal(missing.preliminary, true);
  assert.equal(Object.values(missing.counts).reduce((sum, count) => sum + count, 0), 0);
  assert.equal(reviewPlayerSummary([move({ provisional: true })], "black").preliminary, true);
  assert.equal(reviewPlayerSummary([], "white").accuracy, null);
  assert.equal(reviewPlayerSummary([move({ scoreLoss: NaN })], "black").evaluatedMoves, 0);
});

test("guided review stops at key moves, limits quiet stretches and ends at the available frontier", () => {
  const moves = Array.from({ length: 30 }, (_, i) => move({ moveNumber: i + 1, classification: "good" }));
  moves[4] = move({ moveNumber: 5, classification: "blunder", provisional: true });
  moves[6] = move({ moveNumber: 7, classification: "mistake" });
  moves[21] = move({ moveNumber: 22, classification: "brilliant" });
  assert.equal(nextReviewMove(moves, 1), 7);
  assert.equal(nextReviewMove(moves, 7), 15);
  assert.equal(nextReviewMove(moves, 15), 22);
  assert.equal(nextReviewMove(moves.slice(0, 24), 22), 24);
  assert.equal(nextReviewMove(moves, 30), 30);
  assert.equal(isKeyReviewMove(move({ classification: "great" })), false);
  assert.equal(isKeyReviewMove(move({ alternatives: [
    { move: "C3", scoreLead: 1, winrate: .5, visits: 40, pv: [] },
    { move: "C4", scoreLead: -2, winrate: .4, visits: 15, pv: [] },
  ] })), true);
  assert.equal(isKeyReviewMove(move({ provisional: true, classification: "inaccuracy", scoreLoss: 8, alternatives: [
    { move: "D3", scoreLead: 0, winrate: .6, visits: 12, pv: [] },
  ] })), true);
});
