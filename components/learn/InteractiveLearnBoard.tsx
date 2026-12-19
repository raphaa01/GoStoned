"use client";

import { memo, useId, useMemo, useRef, useState, type CSSProperties } from "react";
import { useBoardDesign } from "@/components/game/BoardDesignProvider";
import { BOARD_GRID_INSET_RATIO, BOARD_GRID_SPAN_RATIO } from "@/lib/client/precisionPlacement";
import type { Board, Position, Stone } from "@/lib/game/types";
import { boardPreviewStarPoints } from "@/lib/game/boardPreview";
import { formatLearn, learnUiCopy } from "@/lib/learn/curriculum";
import { pointKey } from "@/lib/learn/lessonEngine";

type InteractiveLearnBoardProps = Readonly<{
  board: Board;
  onPoint?: (position: Position) => void;
  disabled?: boolean;
  interaction?: "empty" | "stone" | "any";
  emphasis?: readonly Position[];
  selected?: readonly Position[];
  liberties?: readonly Position[];
  territory?: readonly Position[];
  blackTerritory?: readonly Position[];
  whiteTerritory?: readonly Position[];
  group?: readonly Position[];
  lastMove?: Position | null;
  previewColor?: Stone;
  arrows?: readonly (readonly [Position, Position])[];
  showStarPoints?: boolean;
  showZoom?: boolean;
  decorative?: boolean;
  locale: string;
}>;

const GO_COLUMNS = "ABCDEFGHJKLMNOPQRST";

function keys(points: readonly Position[]) {
  return new Set(points.map(pointKey));
}

function InteractiveLearnBoardComponent({
  board,
  onPoint,
  disabled = false,
  interaction = "empty",
  emphasis = [],
  selected = [],
  liberties = [],
  territory = [],
  blackTerritory = [],
  whiteTerritory = [],
  group = [],
  lastMove = null,
  previewColor = "black",
  arrows = [],
  showStarPoints = false,
  showZoom = true,
  decorative = false,
  locale,
}: InteractiveLearnBoardProps) {
  const size = board.length;
  const { design } = useBoardDesign();
  const points = useMemo(() => Array.from({ length: size }), [size]);
  const emphasisKeys = useMemo(() => keys(emphasis), [emphasis]);
  const selectedKeys = useMemo(() => keys(selected), [selected]);
  const libertyKeys = useMemo(() => keys(liberties), [liberties]);
  const territoryKeys = useMemo(() => keys(territory), [territory]);
  const blackTerritoryKeys = useMemo(() => keys(blackTerritory), [blackTerritory]);
  const whiteTerritoryKeys = useMemo(() => keys(whiteTerritory), [whiteTerritory]);
  const groupKeys = useMemo(() => keys(group), [group]);
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [focusIndex, setFocusIndex] = useState(0);
  const [enlarged, setEnlarged] = useState(false);
  const arrowId = useId();
  const inset = Math.max(BOARD_GRID_INSET_RATIO * 100, 50 / size);
  const span = Math.min(BOARD_GRID_SPAN_RATIO * 100, 100 - 2 * inset);
  const end = inset + span;
  const step = size > 1 ? span / (size - 1) : span;
  const spacing = (value: number) => size > 1 ? inset + value * step : 50;
  const position = (value: number) => `${spacing(value)}%`;
  const coordinate = (x: number, y: number) => `${GO_COLUMNS[x] ?? "?"}${size - y}`;
  const copy = learnUiCopy(locale);

  return (
    <div className={`interactive-learn-board-frame${enlarged ? " is-enlarged" : ""}`}>
      {showZoom && size >= 13 ? <button className="learn-text-button learn-board-zoom" aria-pressed={enlarged} onClick={() => setEnlarged((current) => !current)} type="button">{enlarged ? copy.wholeBoard : copy.enlargeBoard}</button> : null}
      <div className="learn-board-viewport" style={enlarged ? { maxHeight: "70svh", overflow: "auto" } : undefined}>
      <div
        aria-colcount={size}
        aria-label={formatLearn(copy.boardLabel, { size })}
        aria-rowcount={size}
        className="go-board interactive-learn-board"
        data-board-design={design}
        data-preview-color={previewColor}
        role="grid"
        style={{
          "--learn-board-point": `${step}%`,
          ...(enlarged ? { minWidth: `${size * 36}px` } : {}),
        } as CSSProperties}
      >
        <svg aria-hidden="true" className="interactive-learn-board__grid" viewBox="0 0 100 100">
          <g shapeRendering="crispEdges">
            {points.map((_, index) => <line className="is-vertical" key={index}
              x1={spacing(index)} x2={spacing(index)} y1={inset} y2={end} vectorEffect="non-scaling-stroke" />)}
            {points.map((_, index) => <line className="is-horizontal" key={index}
              x1={inset} x2={end} y1={spacing(index)} y2={spacing(index)} vectorEffect="non-scaling-stroke" />)}
          </g>
          {showStarPoints && (size === 9 || size === 13 || size === 19) ? boardPreviewStarPoints(size).map(({ x, y }) => (
            <circle cx={spacing(x)} cy={spacing(y)} key={pointKey({ x, y })} r={Math.min(0.7, step * 0.12)} />
          )) : null}
        </svg>
        {arrows.length ? <svg aria-hidden="true" className="interactive-learn-board__arrows" viewBox="0 0 100 100">
          <defs><marker id={arrowId} markerWidth="4" markerHeight="4" refX="3.4" refY="2" orient="auto">
            <path d="M 0 0 L 4 2 L 0 4 Z" />
          </marker></defs>
          {arrows.map(([from, to]) => (
            <line key={`${pointKey(from)}-${pointKey(to)}`} x1={spacing(from.x)} y1={spacing(from.y)}
              x2={spacing(to.x)} y2={spacing(to.y)} markerEnd={`url(#${arrowId})`} />
          ))}
        </svg> : null}
        <div className="interactive-learn-board__points">
          {points.map((_, y) => (
            <div aria-rowindex={y + 1} key={`row-${y}`} role="row">
              {points.map((__, x) => {
                const index = y * size + x;
                const point = { x, y };
                const key = pointKey(point);
                const stone = board[y]?.[x] ?? null;
                const actionable = !disabled && Boolean(onPoint) && (
                  interaction === "any"
                  || (interaction === "empty" && !stone)
                  || (interaction === "stone" && Boolean(stone))
                );
                const label = formatLearn(
                  stone === "black" ? copy.blackStoneAt : stone === "white" ? copy.whiteStoneAt : copy.emptyAt,
                  { coordinate: coordinate(x, y) },
                );
                const moveFocus = (next: number) => {
                  const bounded = Math.max(0, Math.min(size * size - 1, next));
                  setFocusIndex(bounded);
                  window.requestAnimationFrame(() => buttonRefs.current[bounded]?.focus());
                };
                return (
                  <button
                    aria-colindex={x + 1}
                    aria-disabled={!actionable}
                    aria-label={label}
                    aria-selected={selectedKeys.has(key) || undefined}
                    className={[
                      "interactive-learn-board__point",
                      stone ? `has-stone is-${stone}` : "",
                      emphasisKeys.has(key) ? "is-emphasis" : "",
                      selectedKeys.has(key) ? "is-selected" : "",
                      libertyKeys.has(key) ? "is-liberty" : "",
                      territoryKeys.has(key) ? "is-territory" : "",
                      blackTerritoryKeys.has(key) ? "is-black-territory" : "",
                      whiteTerritoryKeys.has(key) ? "is-white-territory" : "",
                      groupKeys.has(key) ? "is-group" : "",
                      lastMove?.x === x && lastMove.y === y ? "is-last" : "",
                    ].filter(Boolean).join(" ")}
                    key={key}
                    onClick={() => actionable && onPoint?.(point)}
                    onFocus={() => setFocusIndex(index)}
                    onKeyDown={(event) => {
                      let next = index;
                      if (event.key === "ArrowLeft") next -= 1;
                      if (event.key === "ArrowRight") next += 1;
                      if (event.key === "ArrowUp") next -= size;
                      if (event.key === "ArrowDown") next += size;
                      if (next !== index) {
                        event.preventDefault();
                        moveFocus(next);
                      }
                    }}
                    ref={(node) => { buttonRefs.current[index] = node; }}
                    role="gridcell"
                    style={{ left: position(x), top: position(y) }}
                    tabIndex={!decorative && focusIndex === index ? 0 : -1}
                    type="button"
                  >
                    {stone ? <span aria-hidden="true" className={`interactive-learn-board__stone stone stone--${stone}`} /> : null}
                    {lastMove?.x === x && lastMove.y === y ? <span aria-hidden="true" className="last-move-mark" /> : null}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>
      </div>
    </div>
  );
}

export const InteractiveLearnBoard = memo(InteractiveLearnBoardComponent);
