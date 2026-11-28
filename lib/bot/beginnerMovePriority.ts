import { applyMove, boardHash, countLiberties, getGroup, getNeighbors } from "@/lib/game/goEngine";
import type { MoveResult, Position } from "@/lib/game/types";
import type { GoStoneBotPosition } from "./modelV1";

type Group = Readonly<{ stones: Position[]; liberties: number }>;
type LegalPlay = Extract<MoveResult, { ok: true }>;

/** Scores the board features a player at this level can act on directly. */
export function createBeginnerMovePriority(
  position: GoStoneBotPosition,
  beginner: number,
  priorHashes: ReadonlySet<string>,
) {
  const { board, toMove } = position;
  const opponent = toMove === "black" ? "white" : "black";
  const lastMove = position.moves.at(-1);
  const lastOwnMove = position.moves.findLast((move) => move.color === toMove && !move.isPass);
  const groups = new Map<number, Group>();
  const pointIndex = ({ x, y }: Position) => y * position.boardSize + x;

  function groupAt(point: Position): Group {
    const cached = groups.get(pointIndex(point));
    if (cached) return cached;

    const stones = getGroup(board, point);
    const group = { stones, liberties: countLiberties(board, stones) };
    for (const stone of stones) groups.set(pointIndex(stone), group);
    return group;
  }

  return (point: Position, played: LegalPlay, ownLiberties: number): number => {
    const ownGroups = new Set<Group>();
    const opposingGroups = new Set<Group>();
    for (const neighbor of getNeighbors(board, point)) {
      const color = board[neighbor.y][neighbor.x];
      if (color === toMove) ownGroups.add(groupAt(neighbor));
      if (played.board[neighbor.y][neighbor.x] === opponent) opposingGroups.add(groupAt(neighbor));
    }

    const wasInAtari = [...ownGroups].some((group) => group.liberties === 1);
    const gainsLiberties = ownLiberties > 2 && [...ownGroups].some((group) => group.liberties === 2);
    const capture = played.captured.length > 0 ? 1.5 + 0.35 * Math.min(3, played.captured.length) : 0;
    const rescue = ownLiberties > 1 && wasInAtari ? 1.9 : 0;
    const connection = ownLiberties > 1 && ownGroups.size > 1 ? 0.9 + 0.9 * beginner : 0;
    let pressure = 0;
    for (const group of opposingGroups) {
      if (group.liberties !== 2 || countLiberties(played.board, group.stones) !== 1) continue;
      let atari = 0.5 + 1.3 * (1 - beginner);
      // Stronger beginners check whether the obvious answer lets the target escape
      // or captures the attacking stone. Only this immediate reply is considered.
      if (beginner < 1) {
        const liberty = group.stones.flatMap((stone) => getNeighbors(played.board, stone))
          .find(({ x, y }) => played.board[y][x] === null);
        if (liberty) {
          const reply = applyMove(played.board, opponent, liberty.x, liberty.y);
          if (reply.ok && !priorHashes.has(boardHash(reply.board))) {
            const escaped = countLiberties(reply.board, getGroup(reply.board, liberty)) >= 3;
            if (escaped || reply.board[point.y][point.x] !== toMove) {
              atari *= 1 - (1 - beginner) * 0.85;
            }
          }
        }
      }
      pressure = Math.max(pressure, atari);
    }

    const distance = lastMove?.x != null && lastMove.y != null
      ? Math.abs(lastMove.x - point.x) + Math.abs(lastMove.y - point.y)
      : 0;
    const attention = 1 - 0.8 * beginner * Math.min(1, Math.max(0, (distance - 2) / 4));
    // A novice often keeps developing a nearby group or follows the opponent's
    // last move even when the local exchange can wait.
    const followsPlay = lastMove && !lastMove.isPass && (ownGroups.size > 0 || opposingGroups.size > 0)
      ? 1.9 * beginner ** 2 * Math.max(0, 1 - distance / 4)
      : 0;
    const ownDistance = lastOwnMove?.x != null && lastOwnMove.y != null
      ? Math.abs(lastOwnMove.x - point.x) + Math.abs(lastOwnMove.y - point.y)
      : Infinity;
    // Staying near the group just played can feel safer than taking a bigger
    // move elsewhere, even when that group already has room to breathe.
    const reinforcesOwnGroup = ownGroups.size > 0 && ownLiberties > 2
      ? 4.2 * beginner * (2 - beginner) * Math.max(0, 1 - ownDistance / 5)
      : 0;
    return Math.max(followsPlay, reinforcesOwnGroup)
      + attention * Math.max(capture, rescue, connection, gainsLiberties ? 0.65 : 0, pressure);
  };
}
