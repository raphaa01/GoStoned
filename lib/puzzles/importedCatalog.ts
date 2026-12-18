import bundle from "./imported/gostone-puzzles.json";
import approvedLab from "./imported/approved-lab-puzzles.json";
import { createHash } from "node:crypto";
import { fromGtpCoordinate, toGtpCoordinate } from "@/lib/analysis/coordinates";
import { applyMove, boardHash, createEmptyBoard } from "@/lib/game/goEngine";
import type { Board, Position, Stone } from "@/lib/game/types";
import { SUPPORTED_LOCALES, type LocalizedText } from "@/lib/i18n/config";
import type { LabPuzzleEstimate, PuzzlePly } from "./types";

type SourceStone = { color: "B" | "W"; point: [number, number] };
type SourcePath = {
  moves: Array<{ color: "B" | "W"; move: string; point: [number, number] | null }>;
  explanation?: string;
  terminalPosition: { stones: SourceStone[]; goalReached: boolean };
};
type SourcePuzzle = {
  id: string;
  kind?: string;
  goal?: string;
  labEstimate?: LabPuzzleEstimate;
  playback: {
    kyu: number;
    initialPosition: {
      stones: SourceStone[];
      toPlay: "B" | "W";
      goalType: string;
      target: { color: "B" | "W"; points: [number, number][] };
      secondaryTarget?: { points: [number, number][] } | null;
      region: { x: number; y: number; width: number; height: number };
    };
    solution: SourcePath;
    wrongPaths: SourcePath[];
  };
  nodes: Record<string, { choices: Record<string, { correct: boolean | null; line: string[]; explanation: string; defenses?: Record<string, string[]> }> }>;
};
export type ImportedPath = { line: PuzzlePly[]; solved: boolean; explanation: LocalizedText };
export type ImportedPuzzle = {
  id: string; board: Board; toPlay: Stone; rankKyu: number; order: number;
  viewportSize: number; goal: LocalizedText; goalLabel: LocalizedText; paths: ImportedPath[];
  viewportOrigin?: Position;
  secondaryTarget?: Position[];
  labEstimate?: LabPuzzleEstimate;
  target: Position[]; targetColor: Stone; goalType: string;
};
export const IMPORTED_CATALOG_VERSION = "gostone-import-0.1";
export const IMPORTED_DAILY_START_DATE = "2026-10-08";
export const EXPANDED_DAILY_START_DATE = "2026-12-13";
export const PUZZLE_EXPORT_SUMMARY = bundle.exportSummary;
export const LAB_PUZZLE_EXPORT_SUMMARY = approvedLab.exportSummary;
export function puzzleText(en: string, de: string): LocalizedText {
  return Object.fromEntries(SUPPORTED_LOCALES.map((locale) => [locale, locale === "de" ? de : en])) as LocalizedText;
}
const color = (value: "B" | "W"): Stone => value === "B" ? "black" : "white";
const labGoalEnglish: Record<string, string> = {
  capture: "Capture the marked group in at most two moves of your own.",
  kill: "Kill the marked group. Take away its eye space and capture it.",
  life: "Make the marked group live.",
  connect: "Connect the two marked groups with at least two liberties left.",
  escape: "Connect the weak group to the marked supporting group and obtain at least five liberties or two safe eyes.",
  semeai: "Win the capturing race. Capture the marked enemy group and save your marked group.",
  tesuji: "Capture the marked group with a tactical countercapture.",
};
const shortGoals: Record<string, [string, string]> = {
  capture: ["Capture the group", "Gruppe fangen"],
  kill: ["Kill the group", "Gruppe töten"],
  life: ["Save the group", "Gruppe retten"],
  connect: ["Connect the groups", "Gruppen verbinden"],
  escape: ["Connect to support", "Zur Stützgruppe verbinden"],
  semeai: ["Win the capturing race", "Fangwettlauf gewinnen"],
  tesuji: ["Find the tesuji", "Tesuji finden"],
  "two-eyes": ["Make two eyes", "Zwei Augen bilden"],
  "capture-or-ko": ["Capture or force ko", "Fangen oder Ko erzwingen"],
};

export function replayPuzzleLine(base: Board, line: readonly PuzzlePly[]): Board {
  let board = base;
  let previous: string | null = null;
  for (const ply of line) {
    if (ply.move === "pass") { previous = boardHash(board); continue; }
    const applied = applyMove(board, ply.color, ply.x, ply.y);
    if (!applied.ok || boardHash(applied.board) === previous) throw new Error("Imported puzzle has an illegal move or ko recapture.");
    previous = boardHash(board);
    board = applied.board;
  }
  return board;
}

function importPuzzle(source: SourcePuzzle, index: number): ImportedPuzzle {
  const initial = source.playback.initialPosition;
  const isNewLabPuzzle = Boolean(source.labEstimate);
  const { region } = initial;
  const viewportSize = Math.max(region.width, region.height);
  const viewportOrigin = isNewLabPuzzle
    ? { x: Math.min(region.x, 19 - viewportSize), y: Math.min(region.y, 19 - viewportSize) }
    : undefined;
  // Keep the original coordinates and board for new positions. The original
  // mirrored coordinates remain the same for previously stored attempts.
  const point = ([x, y]: [number, number]): Position => ({
    x: !isNewLabPuzzle && region.x > 0 ? 18 - x : x,
    y: !isNewLabPuzzle && region.y > 0 ? 18 - y : y,
  });
  const boardFrom = (stones: SourceStone[]) => {
    const board = createEmptyBoard(19);
    for (const stone of stones) { const { x, y } = point(stone.point); if (board[y][x]) throw new Error("Overlapping imported stones."); board[y][x] = color(stone.color); }
    return board;
  };
  const board = boardFrom(initial.stones);
  const toPlay = color(initial.toPlay);
  const plyFrom = (move: string, player: Stone): PuzzlePly => {
    const position = fromGtpCoordinate(19, move);
    if (position.isPass) return { color: player, move: "pass", x: -1, y: -1 };
    const transformed = point([position.x!, position.y!]);
    return { ...transformed, color: player, move: toGtpCoordinate(19, { ...transformed, isPass: false }) };
  };
  const lineFrom = (moves: string[]) => moves.map((move, i) => plyFrom(move, i % 2 === 0 ? toPlay : toPlay === "black" ? "white" : "black"));
  const paths: ImportedPath[] = [];
  const knownLines = new Set<string>();
  for (const [i, path] of [source.playback.solution, ...source.playback.wrongPaths].entries()) {
    const line = lineFrom(path.moves.map((move) => move.move));
    if (boardHash(replayPuzzleLine(board, line)) !== boardHash(boardFrom(path.terminalPosition.stones))) throw new Error(`Imported terminal position mismatch: ${source.id}`);
    knownLines.add(line.map((ply) => ply.move).join("/"));
    paths.push({ line, solved: i === 0, explanation: puzzleText(i === 0 ? "Goal reached." : "This continuation does not reach the goal.", path.explanation ?? (i === 0 ? "Ziel erreicht." : "Diese Folge erreicht das Ziel nicht.")) });
  }
  for (const [prefix, node] of Object.entries(source.nodes)) {
    for (const choice of Object.values(node.choices)) {
      if (choice.correct === null || !choice.line.length) continue;
      const variants = isNewLabPuzzle && choice.correct ? [choice.line, ...Object.values(choice.defenses ?? {})] : [choice.line];
      for (const variant of variants) {
        const line = lineFrom([...prefix.split("/").filter(Boolean), ...variant]);
        // The trainer advances with stone placements. The mandatory main line
        // is pass-free, and a defense played only on a pass branch stays in the source.
        if (isNewLabPuzzle && choice.correct && line.some((ply) => ply.color === toPlay && ply.move === "pass")) continue;
        const key = line.map((ply) => ply.move).join("/");
        if (knownLines.has(key)) continue;
        replayPuzzleLine(board, line);
        knownLines.add(key);
        paths.push({ line, solved: choice.correct, explanation: puzzleText(choice.correct ? "Goal reached." : "This continuation does not reach the goal.", choice.explanation) });
      }
    }
  }
  const englishGoal = source.kind && labGoalEnglish[source.kind];
  const shortGoal = shortGoals[isNewLabPuzzle ? source.kind ?? initial.goalType : initial.goalType] ?? shortGoals.capture;
  return {
    id: source.id.replace(/^(........)(....)(....)(....)(............)$/, "$1-$2-$3-$4-$5"),
    board, toPlay, rankKyu: source.playback.kyu, order: index + 1,
    viewportSize, viewportOrigin, labEstimate: source.labEstimate,
    goal: englishGoal && source.goal ? puzzleText(englishGoal, source.goal)
      : initial.goalType === "two-eyes" ? puzzleText("Make two eyes.", "Bilde zwei Augen.")
      : initial.goalType === "capture-or-ko" ? puzzleText("Capture or force ko.", "Fange die Gruppe oder erzwinge Ko.")
      : puzzleText("Capture the marked group.", "Fange die markierte Gruppe."),
    goalLabel: puzzleText(...shortGoal),
    paths, target: initial.target.points.map(point), targetColor: color(initial.target.color), goalType: initial.goalType,
    secondaryTarget: initial.secondaryTarget?.points.map(point),
  };
}
const previousLabEstimates = new Map(approvedLab.existing.map(({ id, labEstimate }) => [id, labEstimate as LabPuzzleEstimate]));
const previousCatalog = (bundle.puzzles as unknown as SourcePuzzle[]).map((source, index) => {
  const puzzle = importPuzzle(source, index);
  const labEstimate = previousLabEstimates.get(source.id);
  return labEstimate ? { ...puzzle, rankKyu: labEstimate.kyu, labEstimate } : puzzle;
});
const newCatalog = (approvedLab.puzzles as unknown as SourcePuzzle[]).map((source, index) => importPuzzle(source, index + previousCatalog.length));
export const IMPORTED_PUZZLES = [...previousCatalog, ...newCatalog];
export function dailyImportedPuzzle(date: string): ImportedPuzzle {
  const expanded = date >= EXPANDED_DAILY_START_DATE;
  const pool = expanded ? IMPORTED_PUZZLES : previousCatalog;
  const start = expanded ? EXPANDED_DAILY_START_DATE : IMPORTED_DAILY_START_DATE;
  const day = Math.floor((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86_400_000);
  const offset = expanded ? previousCatalog.length : 0;
  return pool[(((day + offset) % pool.length) + pool.length) % pool.length];
}
export function dailyImportedPuzzleId(date: string): string {
  // Each date has separate attempts, so solving practice or a previous cycle
  // never reveals today's answer or prevents playing the repeated position.
  return createHash("sha256").update(`${IMPORTED_CATALOG_VERSION}:daily:${date}`).digest("hex").slice(0, 32)
    .replace(/^(........)(....)(....)(....)(............)$/, "$1-$2-$3-$4-$5");
}
export function matchingPuzzlePaths(puzzle: ImportedPuzzle, progress: readonly PuzzlePly[]): ImportedPath[] {
  return puzzle.paths.filter((path) => progress.every((ply, i) => path.line[i]?.move === ply.move && path.line[i]?.color === ply.color));
}
