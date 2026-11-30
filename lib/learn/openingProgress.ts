import type { OpeningPhase, OpeningRole, Orientation } from "./openings";

export type OpeningBookmark = Readonly<{
  lesson: string;
  phase: OpeningPhase;
  index: number;
  path: readonly string[];
  orientation: Orientation;
  wrong: number;
  right: number;
  hints: number;
  hint: number;
  errors: number;
  helps: number;
  attemptId: string;
  at: number;
  answer?: string;
}>;

export type OpeningAttempt = Readonly<{
  id: string;
  lesson: string;
  variant: string;
  role: OpeningRole;
  phase: "guided" | "independent" | "transfer" | "training";
  right: number;
  wrong: number;
  hints: number;
  at: number;
  partial?: true;
  task?: number;
}>;

export type OpeningProgress = Readonly<{
  completed: readonly string[];
  seen: readonly string[];
  attempts: readonly OpeningAttempt[];
  bookmark?: OpeningBookmark;
}>;
export type OpeningsProgress = Readonly<Partial<Record<string, OpeningProgress>>>;

const phases = new Set(["theory", "guided", "independent", "transfer", "complete"]);
const attemptPhases = new Set(["guided", "independent", "transfer", "training"]);
const identifier = (value: unknown): value is string => typeof value === "string"
  && value !== "constructor" && /^[a-z0-9][a-z0-9-]{0,55}$/.test(value);
const point = (value: unknown): value is string => typeof value === "string" && /^[A-HJ-T](?:[1-9]|1[0-9])$/.test(value);
const record = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const nonnegative = (value: unknown, max: number): value is number => typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value <= max;
const date = (value: unknown): value is number => nonnegative(value, 8_640_000_000_000_000);
const count = (value: unknown) => nonnegative(value, 10_000) ? value : 0;
const sortedUnique = (items: readonly string[], max: number) => [...new Set(items)].sort().slice(0, max);

export function emptyOpeningProgress(): OpeningProgress {
  return { completed: [], seen: [], attempts: [] };
}

function parseBookmark(value: unknown): OpeningBookmark | undefined {
  if (!record(value) || !identifier(value.lesson) || !identifier(value.attemptId)
    || typeof value.phase !== "string" || !phases.has(value.phase) || !nonnegative(value.index, 300)
    || !date(value.at) || !Array.isArray(value.path) || value.path.length > 100 || !value.path.every(point)
    || !record(value.orientation) || !nonnegative(value.orientation.rotation, 3)
    || typeof value.orientation.mirror !== "boolean" || typeof value.orientation.swap !== "boolean") return;
  return {
    lesson: value.lesson, phase: value.phase as OpeningPhase, index: value.index, at: value.at,
    path: value.path, orientation: { rotation: value.orientation.rotation, mirror: value.orientation.mirror, swap: value.orientation.swap },
    right: count(value.right), wrong: count(value.wrong), hints: count(value.hints), hint: Math.min(4, count(value.hint)),
    errors: count(value.errors), helps: count(value.helps), attemptId: value.attemptId,
    ...(point(value.answer) ? { answer: value.answer } : {}),
  };
}

function parseAttempt(value: unknown): OpeningAttempt | undefined {
  if (!record(value) || !identifier(value.id) || !identifier(value.lesson) || !identifier(value.variant) || !date(value.at)
    || (value.role !== "invader" && value.role !== "defender") || typeof value.phase !== "string" || !attemptPhases.has(value.phase)) return;
  return {
    id: value.id, lesson: value.lesson, variant: value.variant, role: value.role, phase: value.phase as OpeningAttempt["phase"],
    right: count(value.right), wrong: count(value.wrong), hints: count(value.hints), at: value.at,
    ...(value.partial === true ? { partial: true } : {}),
    ...(value.phase === "transfer" && nonnegative(value.task, 300) ? { task: value.task } : {}),
  };
}

function compareRecency(left: { at: number }, right: { at: number }) {
  return right.at - left.at || JSON.stringify(right).localeCompare(JSON.stringify(left), "en");
}

function recentAttempts(input: readonly OpeningAttempt[]): OpeningAttempt[] {
  const latest = [...input].sort(compareRecency);
  const ids = new Set<string>();
  const perSkill = new Map<string, number>();
  return latest.filter((attempt) => {
    if (ids.has(attempt.id)) return false;
    ids.add(attempt.id);
    const scope = attempt.phase === "transfer" ? "transfer" : attempt.partial ? "partial" : "sequence";
    const skill = `${attempt.variant}:${attempt.role}:${scope}`;
    const retained = perSkill.get(skill) ?? 0;
    perSkill.set(skill, retained + 1);
    return retained < 12;
  }).slice(0, 180);
}

export function parseOpeningsProgress(value: unknown): OpeningsProgress {
  if (!record(value)) return {};
  return Object.fromEntries(Object.entries(value).filter(([id, state]) => identifier(id) && record(state))
    .sort(([left], [right]) => left.localeCompare(right, "en")).slice(0, 16).map(([id, state]) => {
      const raw = state as Record<string, unknown>;
      const bookmark = parseBookmark(raw.bookmark);
      return [id, {
        completed: sortedUnique(Array.isArray(raw.completed) ? raw.completed.filter(identifier) : [], 100),
        seen: sortedUnique(Array.isArray(raw.seen) ? raw.seen.filter((key): key is string =>
          typeof key === "string" && /^[a-z0-9-]{1,56}:[0-9]{1,3}$/.test(key)) : [], 450),
        attempts: recentAttempts(Array.isArray(raw.attempts) ? raw.attempts.flatMap((item) => parseAttempt(item) ?? []) : []),
        ...(bookmark ? { bookmark } : {}),
      }];
    }));
}

export function mergeOpeningsProgress(local: OpeningsProgress, remote: OpeningsProgress): OpeningsProgress {
  const result = { ...remote, ...local };
  for (const id of Object.keys(result)) {
    const first = local[id];
    const second = remote[id];
    if (!first || !second) continue;
    const bookmark = [first.bookmark, second.bookmark].filter((item): item is OpeningBookmark => Boolean(item)).sort(compareRecency)[0];
    result[id] = {
      completed: sortedUnique([...first.completed, ...second.completed], 100),
      seen: sortedUnique([...first.seen, ...second.seen], 450),
      attempts: recentAttempts([...first.attempts, ...second.attempts]),
      ...(bookmark ? { bookmark } : {}),
    };
  }
  return result;
}

export function addOpeningAttempt(progress: OpeningProgress, attempt: OpeningAttempt): OpeningProgress {
  return { ...progress, attempts: recentAttempts([...progress.attempts, attempt]) };
}

const day = 86_400_000;

export function openingMastery(progress: OpeningProgress, variant: string, role: OpeningRole, now = Date.now()) {
  const attempts = progress.attempts.filter((attempt) => attempt.variant === variant && attempt.role === role);
  const practice = attempts.filter(({ phase, partial }) => phase !== "transfer" && !partial);
  const last = practice[0]?.at ?? 0;
  const clean = (attempt: OpeningAttempt) => attempt.right > 0 && attempt.wrong === 0 && attempt.hints === 0;
  let streak = 0;
  let lastCleanAt: number | undefined;
  for (const attempt of practice) {
    if (attempt.phase === "guided") continue;
    if (!clean(attempt)) break;
    // Replaying immediately builds familiarity but does not count as a spaced review.
    if (lastCleanAt === undefined || lastCleanAt - attempt.at >= day * 0.75) {
      streak++;
      lastCleanAt = attempt.at;
    }
  }
  const lastPractice = practice[0];
  const missed = lastPractice && !clean(lastPractice);
  const intervals = [1, 2, 5, 12, 25, 45];
  const dueAt = last ? last + (missed ? day / 6 : intervals[Math.min(streak, intervals.length - 1)] * day) : 0;
  const weakness = attempts.slice(0, 5).reduce((sum, attempt, index) => (
    sum + (attempt.wrong * 2 + attempt.hints) / (index + 1)
  ), 0);
  return { level: Math.min(5, streak), dueAt, due: dueAt <= now, weakness, last };
}

export function openingWeight(
  progress: OpeningProgress, id: string, role: OpeningRole, mode: "mixed" | "weak" | "targeted" | "review",
  now = Date.now(),
) {
  const state = openingMastery(progress, id, role, now);
  const days = state.last ? Math.max(0, (now - state.last) / day) : 4;
  if (mode === "review" && !state.due) return 0;
  if (mode === "targeted") return 1;
  return 1 + Math.min(8, days) * 0.3 + Math.min(12, state.weakness) * (mode === "weak" ? 2 : 0.65)
    + (state.due ? 1.5 : 0) + (5 - state.level) * 0.25;
}
