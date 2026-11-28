import { applyMove, boardHash, createEmptyBoard } from "@/lib/game/goEngine";
import { replayJapaneseNormalPlayBoardLegality, type JapanesePersistedMove } from "@/lib/game/japaneseKo";
import { countedTerritoryPoints, scoreJapaneseTerritory } from "@/lib/game/japaneseScoring";
import { GOSTONE_BOT_MODEL } from "@/lib/bot/modelV1";
import type { Board, BoardSize, Position, Stone } from "@/lib/game/types";
import { minimumBotPassPlacements } from "@/lib/bot/browserMovePolicy";
import { pointKey } from "./lessonEngine";

export function reachedLearnGameEnd(
  moves: readonly (Position | null)[],
  size: BoardSize,
): boolean {
  return moves.filter((move) => move !== null).length >= minimumBotPassPlacements(size)
    && moves.some((move, index) => move !== null && index % 2 === 0)
    && moves.some((move, index) => move !== null && index % 2 === 1);
}

export function scoreLearnGame(moves: readonly (Position | null)[], deadStones: Position[], neutralRegionSeeds: Position[], size: BoardSize = 9) {
  if (![9, 13, 19].includes(size)) throw new Error("invalid_board_size");
  if (moves.length < 2 || moves.at(-1) !== null || moves.at(-2) !== null) throw new Error("two_passes_required");
  let board = createEmptyBoard(size);
  const record: JapanesePersistedMove[] = [];
  for (const [index, point] of moves.entries()) {
    const color: Stone = index % 2 === 0 ? "black" : "white";
    if (point !== null) {
      const next = applyMove(board, color, point.x, point.y);
      if (!next.ok) throw new Error("illegal_game_record");
      board = next.board;
    }
    record.push({ moveNumber: index + 1, color, x: point?.x ?? null, y: point?.y ?? null, isPass: point === null, createdAt: "2000-01-01T00:00:00.000Z", boardHash: boardHash(board) });
  }
  const replay = replayJapaneseNormalPlayBoardLegality(size, record);
  const { settledBoard, dame, scoredNeutralSeeds } = learnSettlementPreview(board, deadStones, neutralRegionSeeds);
  const score = scoreJapaneseTerritory({
    board, prisoners: replay.prisoners, deadStones, agreedNeutralRegionSeeds: scoredNeutralSeeds, komi: GOSTONE_BOT_MODEL.komi,
  });
  const territory = countedTerritoryPoints(board, deadStones, scoredNeutralSeeds);
  return { score, board: settledBoard, blackTerritory: territory.black, whiteTerritory: territory.white, dame };
}

/** Normal dame already score zero. A seed is only needed to exclude an otherwise enclosed region. */
export function learnSettlementPreview(
  board: Board,
  deadStones: Position[],
  neutralRegionSeeds: Position[] = [],
) {
  const territory = countedTerritoryPoints(board, deadStones);
  const settledBoard = board.map((row) => [...row]);
  deadStones.forEach(({ x, y }) => { settledBoard[y][x] = null; });
  const owned = new Set([...territory.black, ...territory.white].map(pointKey));
  const dame = settledBoard.flatMap((row, y) => row.flatMap((stone, x) => (
    stone === null && !owned.has(pointKey({ x, y })) ? [{ x, y }] : []
  )));
  const dameKeys = new Set(dame.map(pointKey));
  const scoredNeutralSeeds = neutralRegionSeeds.filter((point) => !dameKeys.has(pointKey(point)));
  return { settledBoard, dame, scoredNeutralSeeds };
}
