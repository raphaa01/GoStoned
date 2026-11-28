import type { Position } from "@/lib/game/types";
import { createLearnGame, passLearnMove, playLearnMove, type LearnGamePosition } from "./lessonEngine";

export type LearnGameDraft = Readonly<{
  gameId: string;
  position: LearnGamePosition;
  phase: "playing" | "scoring" | "finished";
  deadStones: Position[];
  neutralSeeds: Position[];
}>;

function isPoint(value: unknown, size: number): value is Position {
  if (!value || typeof value !== "object") return false;
  const point = value as Position;
  return Number.isInteger(point.x) && Number.isInteger(point.y)
    && point.x >= 0 && point.x < size && point.y >= 0 && point.y < size;
}

export function parseLearnGameDraft(value: unknown, initial: LearnGamePosition): LearnGameDraft | null {
  if (!value || typeof value !== "object") return null;
  const draft = value as Record<string, unknown>;
  const size = initial.board.length;
  const phase = draft.phase;
  if (typeof draft.gameId !== "string" || !/^[a-f0-9-]{36}$/.test(draft.gameId)
      || !Array.isArray(draft.moves) || draft.moves.length > 3000
      || !Array.isArray(draft.deadStones) || draft.deadStones.length > size * size
      || !Array.isArray(draft.neutralSeeds) || draft.neutralSeeds.length > size * size
      || !draft.deadStones.every((point) => isPoint(point, size))
      || !draft.neutralSeeds.every((point) => isPoint(point, size))
      || (phase !== "playing" && phase !== "scoring" && phase !== "finished")) return null;
  let position = initial;
  for (const move of draft.moves) {
    if (move === null) {
      position = passLearnMove(position);
      continue;
    }
    if (!isPoint(move, size)) return null;
    const result = playLearnMove(position, move);
    if (!result.ok) return null;
    position = result.position;
  }
  if (phase !== "playing" && (size === 5
    ? !position.moves.at(-1)?.captured.length
    : position.consecutivePasses < 2)) return null;
  if (phase === "playing" && (draft.consecutivePasses === 0 || draft.consecutivePasses === 1)
      && draft.consecutivePasses <= position.consecutivePasses) {
    position = { ...position, consecutivePasses: draft.consecutivePasses };
  }
  return { gameId: draft.gameId, position, phase, deadStones: draft.deadStones, neutralSeeds: draft.neutralSeeds };
}

export function readLearnGameDraft(key: string, initial: LearnGamePosition): LearnGameDraft | null {
  try {
    return parseLearnGameDraft(JSON.parse(window.localStorage.getItem(key) ?? "null"), initial);
  } catch {
    return null;
  }
}

export function writeLearnGameDraft(key: string, draft: LearnGameDraft): void {
  try {
    window.localStorage.setItem(key, JSON.stringify({
      boardSize: draft.position.board.length,
      consecutivePasses: draft.position.consecutivePasses,
      gameId: draft.gameId, phase: draft.phase, deadStones: draft.deadStones, neutralSeeds: draft.neutralSeeds,
      moves: draft.position.moves.map((move) => move.position),
    }));
  } catch {
    // Keep playing when local storage is disabled or full.
  }
}

export function clearLearnGameDraft(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Course progress can still sync without local storage.
  }
}

export function readLatestLearnGame(key: string): LearnGameDraft | null {
  try {
    const value = JSON.parse(window.localStorage.getItem(key) ?? "null");
    if (value?.phase !== "finished" || ![9, 13, 19].includes(value.boardSize)) return null;
    return parseLearnGameDraft(value, createLearnGame(value.boardSize));
  } catch {
    return null;
  }
}
