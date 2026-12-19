import assert from "node:assert/strict";
import test from "node:test";
import { directThreeThree as course, openingCourses } from "./directThreeThree";
import { boardHash } from "../game/goEngine";
import { groupLiberties, playLearnMove, stonesFromBoard } from "./lessonEngine";
import {
  addOpeningAttempt, emptyOpeningProgress, openingMastery, openingWeight,
  mergeOpeningsProgress, parseOpeningsProgress, type OpeningAttempt,
} from "./openingProgress";
import { emptyLearnProgress, mergeLearnProgress, parseLearnProgress } from "./progress";
import { advanceOpening, canResumeOpening, openingBookmark, practiceResult, validateOpeningCourse, weakOpeningTasks } from "./openingSession";
import {
  availableOpeningVariants, chooseOpeningReply, createOpeningTree, displayColor, displayPoint, drillEdges,
  inspectOpeningMove, replayOpening, upright, type OpeningDrill,
} from "./openings";

const root = createOpeningTree(course.variants);
const shared = ["C17", "C16", "D17"];
const variant = (id: string) => course.variants.find((item) => item.id === id)!;
const path = (id: string) => variant(id).steps.map(({ at }) => at);

test("all published course diagrams, continuations and solutions are legal", () => {
  for (const item of openingCourses) validateOpeningCourse(item);
  const invalid = { ...course, lessons: [{ ...course.lessons[0], transfer: [{
    prompt: { de: "Test", en: "Test" }, feedback: { de: "Test", en: "Test" },
    answers: [{ at: "D16", rating: "standard" as const, comment: { de: "Test", en: "Test" } }],
  }] }, ...course.lessons.slice(1)] };
  assert.throws(() => validateOpeningCourse(invalid), /illegal opening move/i);
});

test("variation branches are introduced progressively, and replies can differ", () => {
  const main = path("straight-extension");
  const single: OpeningDrill = { variants: ["straight-extension"], role: "invader" };
  const learned = availableOpeningVariants(course, ["idea", "main-line", "direction", "hane"]);
  assert.deepEqual(learned.map(({ id }) => id), ["straight-extension", "hane-push"]);
  assert.deepEqual(drillEdges(course, root, single, shared).map(({ step }) => step.at), ["E16"]);
  const mixed: OpeningDrill = { ...single, variants: learned.map(({ id }) => id), mixed: true };
  const edges = drillEdges(course, root, mixed, shared);
  assert.deepEqual(edges.map(({ step }) => step.at), ["E16", "E17"]);
  assert.equal(chooseOpeningReply(edges, () => 1, () => 0)?.step.at, "E16");
  assert.equal(chooseOpeningReply(edges, (id) => id === "hane-push" ? 10 : 1, () => 0.25)?.step.at, "E17");
  assert.equal(practiceResult(course, root, mixed, main), "straight-extension");
  assert.equal(practiceResult(course, root, mixed, path("hane-push")), "hane-push");
  assert.equal(drillEdges(course, root, mixed, main).length, 0);
});

test("legal alternative, contextual mistake, illegal move and unknown move stay distinct", () => {
  const drill: OpeningDrill = { variants: ["straight-extension"], role: "defender" };
  const position = replayOpening(course, shared);
  const inspect = (at: string) => inspectOpeningMove(course, position, root, drill, shared,
    displayPoint(course, at, upright), upright).kind;
  assert.equal(inspect("E16"), "accepted");
  assert.equal(inspect("E17"), "other-line");
  assert.equal(inspect("Q4"), "uncovered");
  assert.equal(inspect("D16"), "illegal");

  const prefix = path("ignored-atari").slice(0, -2);
  const atari = replayOpening(course, prefix, "tenuki");
  assert.equal(inspectOpeningMove(course, atari, root, { ...drill, setup: "tenuki" }, prefix,
    displayPoint(course, "R3", upright), upright).kind, "mistake");
});

test("drills accept either equivalent corner and keep the chosen line on resume", () => {
  const lesson = course.lessons.find(({ id }) => id === "whole-board")!;
  const drill = lesson.independent[0];
  const bookmark = openingBookmark(lesson, "independent");
  for (const swap of [true, false]) for (const at of ["C17", "R3"]) {
    const orientation = { rotation: 1, mirror: true, swap };
    const position = replayOpening(course, [], drill.setup, orientation);
    const point = displayPoint(course, at, orientation);
    const result = inspectOpeningMove(course, position, root, drill, [], point, orientation);
    assert.equal(result.kind, "accepted");
    if (result.kind !== "accepted") continue;
    const next = playLearnMove(position, point);
    assert.ok(next.ok);
    const state = { ...bookmark, orientation: result.orientation, path: [result.edge.step.at] };
    assert.equal(canResumeOpening(course, root, lesson, state), true);
    assert.deepEqual(replayOpening(course, state.path, drill.setup, state.orientation), next.position);
  }
});

test("a mirrored drill answer must preserve the surrounding stones and prior moves", () => {
  const drill: OpeningDrill = { variants: ["straight-extension"], role: "defender" };
  const prefix = ["C17"];
  const mirroredBlock = displayPoint(course, "D17", upright);
  const symmetric = replayOpening(course, prefix);
  const asymmetric = replayOpening(course, prefix, "left-support");
  assert.equal(inspectOpeningMove(course, symmetric, root, drill, prefix, mirroredBlock, upright).kind, "accepted");
  assert.equal(inspectOpeningMove(course, asymmetric, root, { ...drill, setup: "left-support" },
    prefix, mirroredBlock, upright).kind, "uncovered");
  const wholeBoard = replayOpening(course, prefix, "tenuki");
  assert.equal(inspectOpeningMove(course, wholeBoard, root, { ...drill, setup: "tenuki" },
    prefix, displayPoint(course, "R4", upright), upright).kind, "uncovered");
});

test("whole-board transfers cover both lone star points and all four low approaches", () => {
  const [chooseCorner, tenuki] = course.lessons.find(({ id }) => id === "whole-board")!.transfer;
  assert.deepEqual(chooseCorner.answers.map(({ at }) => at), ["C17", "R3"]);
  for (const answer of chooseCorner.answers) assert.equal(answer.continuation?.length, path("straight-extension").length);
  assert.deepEqual(new Set(tenuki.answers.map(({ at }) => at)), new Set(["R17", "C3", "O17", "R14", "C6", "F3"]));
});

test("all eight transformations and both colors preserve turns, captures and board intersections", () => {
  for (const selected of course.variants) {
    const { id } = selected;
    const original = replayOpening(course, path(id), selected.context);
    for (const rotation of [0, 1, 2, 3]) for (const mirror of [true, false]) for (const swap of [true, false]) {
      const view = { rotation, mirror, swap };
      const transformed = replayOpening(course, path(id), selected.context, view);
      for (const stone of stonesFromBoard(original.board)) {
        const coordinate = `${"ABCDEFGHJKLMNOPQRST"[stone.x]}${19 - stone.y}`;
        const { x, y } = displayPoint(course, coordinate, view);
        assert.equal(transformed.board[y][x], displayColor(stone.color, view));
      }
      assert.equal(transformed.turn, displayColor(original.turn, view));
      assert.equal(transformed.moves.at(-1)?.captured.length, original.moves.at(-1)?.captured.length);
    }
  }
  const capture = replayOpening(course, path("ignored-atari"), "tenuki");
  const outsideCapture = replayOpening(course, path("ignored-outside-atari"), "tenuki");
  assert.equal(capture.moves.at(-1)?.captured.length, 2);
  assert.equal(outsideCapture.moves.at(-1)?.captured.length, 1);
  assert.equal(groupLiberties(capture.board, displayPoint(course, "C17", upright)).length, 0);
});

test("the same shape via two orders keeps the actual move history", () => {
  const jumped = replayOpening(course, path("one-space-jump"));
  const pushed = replayOpening(course, path("push-before-bending"));
  assert.equal(boardHash(jumped.board), boardHash(pushed.board));
  assert.equal(jumped.turn, pushed.turn);
  assert.notDeepEqual(jumped.history, pushed.history);
});

test("lesson bookmarks keep phases, orientation and variation paths independently", () => {
  const lesson = course.lessons[1];
  const current = openingBookmark(lesson, "guided");
  const state = { ...current, path: shared, hint: 4 };
  const serialized = parseOpeningsProgress({ [course.id]: { bookmark: state } });
  const restored = serialized[course.id]!.bookmark!;
  assert.deepEqual(restored, state);
  assert.equal(canResumeOpening(course, root, lesson, restored), true);
  assert.equal(canResumeOpening(course, root, lesson, { ...state, path: [...shared, "E17"] }), false);
  assert.equal(advanceOpening(lesson, state).index, 1);
  assert.equal(advanceOpening(lesson, { ...state, index: 1 }).phase, "independent");
});

test("accounts merge bookmarks and attempts without affecting learning-path choices", () => {
  const id = course.id;
  const starter = openingBookmark(course.lessons[0]);
  const attempt = { id: "a-device", lesson: "main-line", variant: "straight-extension", phase: "training", role: "invader", right: 3, wrong: 0, hints: 0, at: 10 } as const;
  const a = parseLearnProgress({ ...emptyLearnProgress(), currentLessonId: "s1-atari", updatedAt: "2026-11-29T12:03:00Z",
    openings: { [id]: { completed: ["idea"], bookmark: starter, seen: ["idea:0"], attempts: [attempt] } } });
  const b = parseLearnProgress({ ...emptyLearnProgress(), currentLessonId: "s1-board", updatedAt: "2026-11-29T12:00:00Z",
    openings: { [id]: { completed: ["main-line"], bookmark: { ...starter, index: 2, at: starter.at + 1 },
      seen: ["idea:2"], attempts: [attempt, { ...attempt, id: "b-device", at: 11 }] } } });
  const merged = mergeLearnProgress(a, b);
  assert.equal(merged.currentLessonId, "s1-atari");
  assert.deepEqual(merged.openings?.[id]?.completed, ["idea", "main-line"]);
  assert.deepEqual(merged.openings?.[id]?.seen, ["idea:0", "idea:2"]);
  assert.equal(merged.openings?.[id]?.bookmark?.index, 2);
  assert.equal(merged.openings?.[id]?.attempts.length, 2);
  assert.deepEqual(mergeLearnProgress(merged, b), merged);
  assert.deepEqual(mergeOpeningsProgress(a.openings!, b.openings!), mergeOpeningsProgress(b.openings!, a.openings!));
});

test("reviews use spaced clean plays, hint use and role-specific weaknesses", () => {
  const day = 86_400_000;
  const at = 5 * day;
  const attempt: OpeningAttempt = { id: "start", lesson: "main-line", variant: "straight-extension", role: "invader",
    phase: "independent", right: 3, wrong: 0, hints: 0, at };
  const guided = addOpeningAttempt(emptyOpeningProgress(), { ...attempt, phase: "guided" });
  assert.equal(openingMastery(guided, attempt.variant, "invader", at).level, 0);
  const first = addOpeningAttempt(emptyOpeningProgress(), attempt);
  assert.equal(openingMastery(first, attempt.variant, "invader", at).level, 1);
  const repeated = addOpeningAttempt(first, { ...attempt, id: "immediate", at: at + 200 });
  assert.equal(openingMastery(repeated, attempt.variant, "invader", at).level, 1);
  const spaced = addOpeningAttempt(repeated, { ...attempt, id: "spaced", at: at + day * 2 });
  assert.equal(openingMastery(spaced, attempt.variant, "invader", at + day * 2).level, 2);
  assert.equal(openingWeight(spaced, attempt.variant, "invader", "review", at + day * 3), 0);
  const missed = addOpeningAttempt(spaced, { ...attempt, id: "missed", at: at + day * 3, wrong: 1, hints: 4 });
  assert.equal(openingMastery(missed, attempt.variant, "invader", at + day * 4).level, 0);
  assert.equal(openingMastery(missed, attempt.variant, "invader", at + day * 4).due, true);
  assert.equal(openingMastery(missed, attempt.variant, "defender", at + day * 4).weakness, 0);
  assert.ok(openingWeight(missed, attempt.variant, "invader", "weak", at + day * 4) >
    openingWeight(spaced, attempt.variant, "invader", "weak", at + day * 4));
});

test("weak-spot training can revisit the exact failed transfer position", () => {
  const failed: OpeningAttempt = { id: "failed-direction", lesson: "direction", variant: "straight-extension", phase: "transfer",
    task: 1, role: "defender", right: 1, wrong: 2, hints: 0, at: 10 };
  const waiting = addOpeningAttempt({ ...emptyOpeningProgress(), completed: ["idea", "main-line", "direction"] }, failed);
  assert.deepEqual(weakOpeningTasks(course, waiting, [failed.variant]).map(({ lesson, index }) => [lesson.id, index]), [["direction", 1]]);
  assert.equal(weakOpeningTasks(course, waiting, []).length, 0);
  assert.equal(weakOpeningTasks(course, addOpeningAttempt(waiting, { ...failed, id: "solved-direction", wrong: 0, at: 11 }),
    [failed.variant]).length, 0);
});
