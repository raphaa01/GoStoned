import { useId } from "react";
import type { Board, BoardSize } from "@/lib/game/types";
import { goColumnLabel } from "@/lib/game/boardAccessibility";
import { boardPreviewStarPoints } from "@/lib/game/boardPreview";
import { fromGtpCoordinate } from "@/lib/analysis/coordinates";
import styles from "./review.module.css";

function point(size: BoardSize, move?: string) {
  if (!move) return null;
  try {
    const { x, y } = fromGtpCoordinate(size, move);
    return x === undefined || y === undefined ? null : { x, y };
  } catch {
    return null;
  }
}

export function AnalysisBoard({ board, size, playedMove, bestMove, label, bestMoveLabel, mobile }: {
  board: Board; size: BoardSize; playedMove?: string; bestMove?: string; label: string; bestMoveLabel: string; mobile?: boolean;
}) {
  const stoneId = useId();
  const inset = 9;
  const end = 100 - inset;
  const spacing = (end - inset) / (size - 1);
  const position = (value: number) => inset + value * spacing;
  const played = point(size, playedMove);
  const best = point(size, bestMove);
  const starPoints = boardPreviewStarPoints(size);
  const stoneRadius = spacing * .45;
  return (
    <svg aria-label={label} className={styles.board} data-mobile-board={mobile || undefined} role="img" viewBox="0 0 100 100">
      <defs>
        <radialGradient id={`${stoneId}-black`} cx="33%" cy="26%" r="73%">
          <stop offset="0%" stopColor={mobile ? "#666" : "color-mix(in srgb, var(--color-stone-black), white 19%)"} />
          <stop offset={mobile ? "52%" : "57%"} stopColor={mobile ? "#232421" : "var(--color-stone-black)"} />
          <stop offset="100%" stopColor={mobile ? "#050604" : "color-mix(in srgb, var(--color-stone-black), black 45%)"} />
        </radialGradient>
        <radialGradient id={`${stoneId}-white`} cx="33%" cy="26%" r="73%">
          <stop offset="0%" stopColor="white" />
          <stop offset={mobile ? "62%" : "64%"} stopColor={mobile ? "#e9e8e3" : "var(--color-stone-white)"} />
          <stop offset="100%" stopColor={mobile ? "#b6b3ad" : "color-mix(in srgb, var(--color-stone-white), var(--color-board-line) 16%)"} />
        </radialGradient>
      </defs>
      <rect className={styles.boardWood} height="100" rx="2.3" width="100" />
      {Array.from({ length: size }, (_, index) => (
        <g aria-hidden="true" key={index}>
          <line className={styles.boardLine} x1={position(index)} x2={position(index)} y1={inset} y2={end} />
          <line className={styles.boardLine} x1={inset} x2={end} y1={position(index)} y2={position(index)} />
          <text className={styles.boardCoordinates} x={position(index)} y="3.4">{goColumnLabel(size, index)}</text>
          <text className={styles.boardCoordinates} x="3.4" y={position(index)}>{size - index}</text>
        </g>
      ))}
      {starPoints.map((star) => (
        <circle className={styles.boardStar} cx={position(star.x)} cy={position(star.y)} key={`star:${star.x}:${star.y}`} r={size === 19 ? .43 : .57} />
      ))}
      {board.flatMap((row, y) => row.map((stone, x) => stone ? (
        <circle className={styles.boardStone} cx={position(x)} cy={position(y)}
          data-review-stone={`${x}:${y}`} data-color={stone} fill={`url(#${stoneId}-${stone})`} key={`${x}:${y}`} r={stoneRadius} />
      ) : null))}
      {best && (best.x !== played?.x || best.y !== played?.y) ? (
        <>
          <circle aria-hidden="true" className={styles.recommendationHalo} cx={position(best.x)} cy={position(best.y)} r={stoneRadius * .76} />
          <circle className={styles.bestMarker} cx={position(best.x)} cy={position(best.y)} data-review-marker="recommendation" r={stoneRadius * .76}>
            <title>{bestMoveLabel}: {bestMove}</title>
          </circle>
        </>
      ) : null}
      {played ? (
        <circle aria-hidden="true" className={styles.playedMarker} cx={position(played.x)} cy={position(played.y)}
          data-stone={board[played.y][played.x]} r={stoneRadius * .32} />
      ) : null}
    </svg>
  );
}
