import type { Position, Stone } from "@/lib/game/types";
import {
  createLearnGame, opposite, playLearnMove, samePoint, withLearnTurn,
  type LearnGamePosition, type LearnStone,
} from "./lessonEngine";
import type { LocalizedLine } from "./curriculum";

export type OpeningRole = "invader" | "defender";
export type OpeningPhase = "theory" | "guided" | "independent" | "transfer" | "complete";
export type OpeningRating = "standard" | "alternative" | "situational" | "inaccurate" | "mistake";
export type Orientation = Readonly<{ rotation: number; mirror: boolean; swap: boolean }>;
export const upright: Orientation = { rotation: 0, mirror: false, swap: false };
export const openingRoles = ["invader", "defender"] as const;

export type BoardMarks = Readonly<{
  emphasis?: readonly string[];
  group?: readonly string[];
  liberties?: readonly string[];
  territory?: readonly string[];
  arrows?: readonly (readonly [string, string])[];
}>;

export type OpeningStep = Readonly<{
  at: string;
  comment: LocalizedLine;
  hints: readonly [LocalizedLine, LocalizedLine, LocalizedLine];
  rating?: OpeningRating;
  marks?: BoardMarks;
}>;

export type OpeningVariant = Readonly<{
  id: string;
  title: LocalizedLine;
  steps: readonly OpeningStep[];
  source: string;
  unlockedBy?: string;
  context?: string;
  classification: OpeningRating;
}>;

export type OpeningSetup = Readonly<{
  black: readonly string[];
  white: readonly string[];
  turn?: Stone;
}>;

export type TheoryFrame = Readonly<{
  setup?: string;
  path?: readonly string[];
  comment: LocalizedLine;
  marks?: BoardMarks;
}>;

export type OpeningDrill = Readonly<{
  variants: readonly string[];
  role: OpeningRole;
  setup?: string;
  prefix?: readonly string[];
  endAfter?: number;
  vary?: boolean;
  mixed?: boolean;
}>;

type TransferAnswer = Readonly<{
  at: string;
  comment: LocalizedLine;
  rating: Exclude<OpeningRating, "inaccurate" | "mistake">;
  continuation?: readonly string[];
}>;

export type OpeningTransfer = Readonly<{
  setup?: string;
  path?: readonly string[];
  prompt: LocalizedLine;
  answers: readonly TransferAnswer[];
  feedback: LocalizedLine;
  role?: OpeningRole;
  variant?: string;
  mark?: boolean;
  vary?: boolean;
}>;

export type OpeningLesson = Readonly<{
  id: string;
  title: LocalizedLine;
  goal: LocalizedLine;
  theory: readonly TheoryFrame[];
  guided: readonly OpeningDrill[];
  independent: readonly OpeningDrill[];
  transfer: readonly OpeningTransfer[];
}>;

export type OpeningCourse = Readonly<{
  id: string;
  type: string;
  category: string;
  size: 9 | 13 | 19;
  title: LocalizedLine;
  description: LocalizedLine;
  difficulty: LocalizedLine;
  defaultSetup: string;
  practiceSetups?: readonly string[];
  setups: Readonly<Record<string, OpeningSetup>>;
  variants: readonly OpeningVariant[];
  lessons: readonly OpeningLesson[];
  sources: Readonly<Record<string, { title: string; url: string }>>;
}>;

type OpeningEdge = { step: OpeningStep; next: OpeningNode; variants: Set<string> };
export type OpeningNode = { edges: Map<string, OpeningEdge>; endings: string[] };

const columns = "ABCDEFGHJKLMNOPQRST";

export function openingPoint(at: string, size: number): Position {
  const x = columns.indexOf(at[0] ?? "");
  const y = size - Number(at.slice(1));
  if (!/^[A-HJ-T][1-9][0-9]?$/.test(at) || x < 0 || x >= size || y < 0 || y >= size) {
    throw new Error(`Invalid opening intersection ${at} on ${size}×${size}`);
  }
  return { x, y };
}

export function orientPoint({ x, y }: Position, size: number, orientation: Orientation): Position {
  if (orientation.mirror) [x, y] = [y, x];
  for (let turn = 0; turn < orientation.rotation; turn++) [x, y] = [size - 1 - y, x];
  return { x, y };
}

export function displayPoint(course: OpeningCourse, at: string, orientation: Orientation) {
  return orientPoint(openingPoint(at, course.size), course.size, orientation);
}

export function displayColor(color: Stone, orientation: Orientation) {
  return orientation.swap ? opposite(color) : color;
}

export function roleColor(role: OpeningRole, orientation: Orientation) {
  return displayColor(role === "invader" ? "black" : "white", orientation);
}

export function randomOrientation(random = Math.random): Orientation {
  return { rotation: Math.floor(random() * 4), mirror: random() < 0.5, swap: random() < 0.5 };
}

export function initialOpeningPosition(course: OpeningCourse, setupId = course.defaultSetup, orientation = upright) {
  const setup = course.setups[setupId];
  if (!setup) throw new Error(`Unknown opening setup ${setupId}`);
  const stones: LearnStone[] = (["black", "white"] as const).flatMap((color) =>
    setup[color].map((at) => ({ ...displayPoint(course, at, orientation), color: displayColor(color, orientation) })));
  return withLearnTurn(createLearnGame(course.size, stones), displayColor(setup.turn ?? "black", orientation));
}

export function replayOpening(course: OpeningCourse, path: readonly string[], setup?: string, orientation = upright) {
  return path.reduce<LearnGamePosition>((position, at) => {
    const result = playLearnMove(position, displayPoint(course, at, orientation));
    if (!result.ok) throw new Error(`Illegal opening move ${at}: ${result.error}`);
    return result.position;
  }, initialOpeningPosition(course, setup, orientation));
}

export function createOpeningTree(variants: readonly OpeningVariant[]): OpeningNode {
  const root: OpeningNode = { edges: new Map(), endings: [] };
  for (const variant of variants) {
    let node = root;
    for (const step of variant.steps) {
      let edge = node.edges.get(step.at);
      if (!edge) {
        edge = { step, next: { edges: new Map(), endings: [] }, variants: new Set() };
        node.edges.set(step.at, edge);
      }
      edge.variants.add(variant.id);
      node = edge.next;
    }
    node.endings.push(variant.id);
  }
  return root;
}

export function openingNode(root: OpeningNode, path: readonly string[]): OpeningNode | undefined {
  return path.reduce<OpeningNode | undefined>((node, at) => node?.edges.get(at)?.next, root);
}

export function drillEdges(course: OpeningCourse, root: OpeningNode, drill: OpeningDrill, path: readonly string[]) {
  if (drill.endAfter !== undefined && path.length >= drill.endAfter) return [];
  const node = openingNode(root, path);
  if (!node) return [];
  const allowed = (id: string) => drill.variants.includes(id);
  // When a curated short result shares a node with a longer line, the drill
  // explicitly selects the lines it intends to continue.
  return [...node.edges.values()].filter((edge) => [...edge.variants].some((id) => {
    if (!allowed(id)) return false;
    const variant = course.variants.find((item) => item.id === id);
    return !variant?.context || variant.context === (drill.setup ?? course.defaultSetup);
  }));
}

export function inspectOpeningMove(
  course: OpeningCourse, position: LearnGamePosition, root: OpeningNode, drill: OpeningDrill,
  path: readonly string[], point: Position, orientation: Orientation,
) {
  const result = playLearnMove(position, point);
  if (!result.ok) return { kind: "illegal", error: result.error } as const;
  const setup = drill.setup ?? course.defaultSetup;
  const edges = drillEdges(course, root, drill, path);
  const matchingEdge = (view: Orientation) => edges.find(({ step }) =>
    samePoint(displayPoint(course, step.at, view), point));
  const edge = matchingEdge(orientation);
  if (edge) return { kind: "accepted", edge, orientation } as const;

  // Keep the displayed setup and every previous move fixed. This preserves
  // the displayed position and history while letting the rest of the line
  // follow the learner into an equivalent corner or direction.
  const original = course.setups[setup];
  for (const rotation of [0, 1, 2, 3]) for (const mirror of [false, true]) {
    const view = { rotation, mirror, swap: orientation.swap };
    const alternative = matchingEdge(view);
    if (!alternative) continue;
    const sameHistory = path.every((at) =>
      samePoint(displayPoint(course, at, view), displayPoint(course, at, orientation)));
    if (!sameHistory) continue;
    const sameSetup = ([original.black, original.white] as const).every((stones) =>
      stones.every((at) => stones.some((other) =>
        samePoint(displayPoint(course, at, view), displayPoint(course, other, orientation)))));
    if (sameSetup) return { kind: "accepted", edge: alternative, orientation: view } as const;
  }

  const known = [...(openingNode(root, path)?.edges.values() ?? [])].find(({ step, variants }) => (
    samePoint(displayPoint(course, step.at, orientation), point) && course.variants.some((variant) => (
      variants.has(variant.id) && (!variant.context || variant.context === setup)
    ))
  ));
  if (known) return {
    kind: known.step.rating === "mistake" || known.step.rating === "inaccurate" ? known.step.rating : "other-line",
    comment: known.step.comment,
    rating: known.step.rating ?? "standard",
  } as const;
  return { kind: "uncovered" } as const;
}

export function chooseOpeningReply(
  edges: ReturnType<typeof drillEdges>, weight: (id: string) => number, random = Math.random,
) {
  return weightedOpeningChoice(edges, (edge) => Math.max(1, ...[...edge.variants].map(weight)), random);
}

export function weightedOpeningChoice<T>(items: readonly T[], weight: (item: T) => number, random = Math.random): T | undefined {
  const weighted = items.map((item) => ({ item, weight: weight(item) })).filter((entry) => entry.weight > 0);
  let pick = random() * weighted.reduce((total, entry) => total + entry.weight, 0);
  return (weighted.find((entry) => (pick -= entry.weight) < 0) ?? weighted.at(-1))?.item;
}

export function availableOpeningVariants(course: OpeningCourse, completed: readonly string[]) {
  return course.variants.filter((variant) => variant.unlockedBy && completed.includes(variant.unlockedBy));
}
