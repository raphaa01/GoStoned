import type { OpeningBookmark, OpeningProgress } from "./openingProgress";
import {
  createOpeningTree, drillEdges, initialOpeningPosition, openingNode, openingPoint, randomOrientation, replayOpening, roleColor, upright,
  type OpeningCourse, type OpeningDrill, type OpeningLesson, type OpeningNode, type OpeningPhase,
} from "./openings";

export function openingTimestamp(last = 0) {
  return Math.max(Date.now(), last + 1);
}

export function openingBookmark(
  lesson: OpeningLesson, phase: OpeningPhase = "theory", index = 0, previous?: OpeningBookmark, practice?: OpeningDrill,
): OpeningBookmark {
  const drill = practice ?? (phase === "guided" || phase === "independent" ? lesson[phase][index] : undefined);
  const vary = drill?.vary || (phase === "transfer" && lesson.transfer[index]?.vary);
  const attemptId = globalThis.crypto.randomUUID?.() ?? Array.from(globalThis.crypto.getRandomValues(new Uint32Array(4)),
    (part) => part.toString(16).padStart(8, "0")).join("");
  return {
    lesson: lesson.id, phase, index, path: drill?.prefix ?? [], orientation: vary ? randomOrientation() : upright,
    wrong: 0, right: 0, hints: 0, hint: 0, errors: previous?.errors ?? 0, helps: previous?.helps ?? 0,
    at: openingTimestamp(previous?.at), attemptId,
  };
}

export function advanceOpening(lesson: OpeningLesson, current: OpeningBookmark) {
  const phases = ["theory", "guided", "independent", "transfer", "complete"] as const;
  const phase = current.phase;
  if (phase === "complete") return current;
  if (current.index + 1 < lesson[phase].length) {
    if (phase === "theory") return {
      ...current, index: current.index + 1, at: openingTimestamp(current.at),
    };
    return openingBookmark(lesson, phase, current.index + 1, current);
  }
  const next = phases.slice(phases.indexOf(phase) + 1).find((item) => item === "complete" || lesson[item].length);
  return openingBookmark(lesson, next, 0, current);
}

export function practiceResult(course: OpeningCourse, root: OpeningNode, drill: OpeningDrill, path: readonly string[]) {
  const ending = openingNode(root, path)?.endings.find((id) => drill.variants.includes(id));
  if (ending) return ending;
  if (path.length <= (drill.prefix?.length ?? 0)) return drill.variants[0];
  const previous = drillEdges(course, root, drill, path.slice(0, -1)).find(({ step }) => step.at === path.at(-1));
  return drill.variants.find((id) => previous?.variants.has(id));
}

export function canResumeOpening(course: OpeningCourse, root: OpeningNode, lesson: OpeningLesson, current: OpeningBookmark) {
  if (current.lesson !== lesson.id) return false;
  if (current.phase === "complete") return true;
  if (current.phase === "theory") return current.index < lesson.theory.length;
  if (current.phase === "transfer") return Boolean(lesson.transfer[current.index]
    && (!current.answer || lesson.transfer[current.index].answers.some(({ at }) => at === current.answer)));
  const drill = lesson[current.phase][current.index];
  if (!drill) return false;
  const prefix = drill.prefix ?? [];
  if (!prefix.every((at, index) => current.path[index] === at)) return false;
  return current.path.slice(prefix.length).every((at, index) => (
    drillEdges(course, root, drill, current.path.slice(0, prefix.length + index)).some(({ step }) => step.at === at)
  ));
}

export function weakOpeningTasks(course: OpeningCourse, progress: OpeningProgress, variants: readonly string[]) {
  return course.lessons.filter(({ id }) => progress.completed.includes(id)).flatMap((lesson) => (
    lesson.transfer.flatMap((task, index) => {
      if (!task.variant || !variants.includes(task.variant)) return [];
      const recent = progress.attempts.find((attempt) => attempt.phase === "transfer"
        && attempt.lesson === lesson.id && attempt.task === index && attempt.variant === task.variant);
      return recent?.wrong ? [{ lesson, index, weight: 3 + Math.min(9, recent.wrong) * 2 }] : [];
    })
  ));
}

export function validateOpeningCourse(course: OpeningCourse) {
  if (!course.lessons.length || !course.variants.length) throw new Error(`${course.id} is empty`);
  const unique = (ids: readonly string[]) => ids.length === new Set(ids).size;
  if (!unique(course.variants.map(({ id }) => id)) || !unique(course.lessons.map(({ id }) => id))) {
    throw new Error(`${course.id} contains duplicate identifiers`);
  }
  const root = createOpeningTree(course.variants);
  for (const setup of Object.keys(course.setups)) initialOpeningPosition(course, setup);
  for (const variant of course.variants) {
    if (!course.sources[variant.source] || !variant.steps.length || (variant.unlockedBy
      && !course.lessons.some(({ id }) => id === variant.unlockedBy))) throw new Error(`Invalid variant ${variant.id}`);
    replayOpening(course, variant.steps.map(({ at }) => at), variant.context);
  }
  for (const lesson of course.lessons) {
    if (!lesson.theory.length || !lesson.guided.length || !lesson.independent.length) throw new Error(`Missing phase in ${lesson.id}`);
    for (const frame of lesson.theory) {
      replayOpening(course, frame.path ?? [], frame.setup);
      if (frame.marks) {
        for (const at of [...(frame.marks.emphasis ?? []), ...(frame.marks.group ?? []), ...(frame.marks.territory ?? []),
          ...(frame.marks.liberties ?? []), ...(frame.marks.arrows ?? []).flat()]) {
          openingPoint(at, course.size);
        }
      }
    }
    for (const drill of [...lesson.guided, ...lesson.independent]) {
      if (!drill.variants.length) throw new Error(`${lesson.id} has an empty drill`);
      for (const id of drill.variants) {
        const variant = course.variants.find((item) => item.id === id);
        if (!variant || (variant.context && variant.context !== (drill.setup ?? course.defaultSetup))) throw new Error(`Invalid drill variant ${id}`);
        const path = variant.steps.map(({ at }) => at).slice(0, drill.endAfter);
        // Array.slice(0, undefined) returns the full array.
        const prefix = drill.prefix ?? [];
        if (!prefix.every((at, index) => path[index] === at) || path.length <= prefix.length) throw new Error(`Invalid start for ${id}`);
        let position = replayOpening(course, prefix, drill.setup);
        let hasUserMove = false;
        for (let index = prefix.length; index < path.length; index++) {
          if (!drillEdges(course, root, drill, path.slice(0, index)).some(({ step }) => step.at === path[index])) {
            throw new Error(`Missing drill continuation for ${id}`);
          }
          if (position.turn === roleColor(drill.role, upright)) hasUserMove = true;
          position = replayOpening(course, path.slice(0, index + 1), drill.setup);
        }
        if (!hasUserMove) throw new Error(`Drill ${id} gives the learner no move`);
      }
    }
    for (const task of lesson.transfer) {
      const base = task.path ?? [];
      const position = replayOpening(course, base, task.setup);
      if (!task.answers.length || !unique(task.answers.map(({ at }) => at))) throw new Error(`Invalid answers in ${lesson.id}`);
      for (const answer of task.answers) {
        if (answer.continuation?.[0] !== undefined && answer.continuation[0] !== answer.at) throw new Error(`Invalid answer replay in ${lesson.id}`);
        if (task.mark) {
          const point = openingPoint(answer.at, course.size);
          if (position.board[point.y][point.x] !== null) throw new Error(`Occupied marking solution in ${lesson.id}`);
        } else replayOpening(course, [...base, ...(answer.continuation ?? [answer.at])], task.setup);
      }
    }
  }
}
