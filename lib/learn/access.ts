import { LEARN_LESSON_IDS, type LearnLessonId } from "./progress";

const foundations: readonly LearnLessonId[] = [
  "s1-board", "s1-turns", "s1-liberties", "s1-groups", "s1-capture", "s1-atari",
  "s2-goal", "s2-suicide", "s2-ko", "s2-ending", "s2-counting",
];

const firstPlaythrough: readonly LearnLessonId[] = [
  ...foundations.slice(0, 5),
  "s1-capture-go",
  ...foundations.slice(5),
  "s2-first-game",
];

const prerequisites: Partial<Record<LearnLessonId, LearnLessonId>> = {
  "s1-capture-go": "s1-capture",
  "s1-escape": "s1-atari",
  "s1-review": "s1-atari",
  "s2-territory": "s2-goal",
  "s2-pass": "s2-ko",
  "s2-dead": "s2-ko",
  "s2-komi": "s2-ending",
};

export function canOpenLearnLesson(
  lessonId: LearnLessonId,
  completed: ReadonlySet<LearnLessonId>,
  developerAccess = false,
): boolean {
  if (developerAccess || completed.has(lessonId)) return true;
  const foundationIndex = foundations.indexOf(lessonId);
  if (foundationIndex !== -1) return foundations.slice(0, foundationIndex).every((id) => completed.has(id));
  const prerequisite = prerequisites[lessonId];
  return prerequisite ? completed.has(prerequisite) : foundations.every((id) => completed.has(id));
}

export function recommendedLearnLesson(
  completed: ReadonlySet<LearnLessonId>,
  developerAccess = false,
): LearnLessonId {
  return [...firstPlaythrough, ...LEARN_LESSON_IDS].find((id) => (
    !completed.has(id) && canOpenLearnLesson(id, completed, developerAccess)
  )) ?? LEARN_LESSON_IDS[0];
}
