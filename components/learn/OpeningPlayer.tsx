"use client";

import { ArrowLeft, ArrowRight, Lightbulb } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useI18n } from "@/components/i18n/I18nProvider";
import type { Position } from "@/lib/game/types";
import { line } from "@/lib/learn/curriculum";
import { samePoint } from "@/lib/learn/lessonEngine";
import { openingWeight, type OpeningAttempt, type OpeningBookmark, type OpeningProgress } from "@/lib/learn/openingProgress";
import { openingsCopy, type TrainingMode } from "@/lib/learn/openingsCopy";
import { advanceOpening, openingTimestamp, practiceResult } from "@/lib/learn/openingSession";
import {
  chooseOpeningReply, displayPoint, drillEdges, inspectOpeningMove, openingNode, replayOpening, roleColor,
  type OpeningCourse, type OpeningDrill, type OpeningLesson, type OpeningNode,
} from "@/lib/learn/openings";
import { InteractiveLearnBoard } from "./InteractiveLearnBoard";
import { LearnTeacher } from "./LearnTeacher";

type Props = {
  course: OpeningCourse;
  root: OpeningNode;
  lesson: OpeningLesson;
  state: OpeningBookmark;
  progress: OpeningProgress;
  training?: { drill?: OpeningDrill; mode: TrainingMode };
  onUpdate: (value: OpeningBookmark, attempt?: OpeningAttempt) => void;
  onBack: () => void;
  onRepeat: () => void;
  onNext?: () => void;
};

export function OpeningPlayer({ course, root, lesson, state, progress, training, onUpdate, onBack, onRepeat, onNext }: Props) {
  const { locale } = useI18n();
  const copy = openingsCopy(locale);
  const [feedback, setFeedback] = useState<{ attempt: string; text: string; wrong?: boolean } | null>(null);
  const { phase, index, orientation, path } = state;
  const frame = phase === "theory" ? lesson.theory[index] : undefined;
  const task = phase === "transfer" ? lesson.transfer[index] : undefined;
  const drill = training?.drill ?? (phase === "guided" || phase === "independent" ? lesson[phase][index] : undefined);
  const answer = task?.answers.find(({ at }) => at === state.answer);
  const setup = frame?.setup ?? task?.setup ?? drill?.setup;
  const position = useMemo(() => {
    const visiblePath = frame?.path ?? (task ? task.path ?? [] : path);
    const shownPath = answer && !task?.mark ? [...visiblePath, ...(answer.continuation ?? [answer.at])] : visiblePath;
    return replayOpening(course, shownPath, setup, orientation);
  }, [course, frame, task, path, answer, setup, orientation]);
  const edges = useMemo(() => drill && phase !== "complete" ? drillEdges(course, root, drill, path) : [], [course, root, drill, path, phase]);
  const assignedRole = drill?.role ?? task?.role;
  const player = assignedRole ? roleColor(assignedRole, orientation) : position.turn;
  const replying = Boolean(drill && edges.length && position.turn !== player);
  const solved = Boolean(answer || (drill && !edges.length));
  const activeFeedback = feedback?.attempt === state.attemptId ? feedback : null;
  const primary = edges[0];
  const hintPoint = phase === "guided" && state.hint === 4 && primary && !replying
    ? displayPoint(course, primary.step.at, orientation) : undefined;
  const hintText = primary && state.hint > 0 && !replying
    ? (state.hint === 4 ? copy.shown : line(primary.step.hints[state.hint - 1], locale)) : undefined;
  const marks = frame?.marks;
  const map = (points: readonly string[] | undefined) => points?.map((at) => displayPoint(course, at, orientation));
  const moveCount = drill ? state.right : 0;
  const mode = training?.mode ?? "mixed";
  const mixed = Boolean(drill?.mixed);

  useEffect(() => {
    if (!replying || !drill) return;
    const timer = window.setTimeout(() => {
      const reply = mixed
        ? chooseOpeningReply(edges, (id) => drill.variants.includes(id) ? openingWeight(progress, id, drill.role, mode) : 0)
        : edges[0];
      if (reply) onUpdate({ ...state, path: [...path, reply.step.at], hint: 0, at: openingTimestamp(state.at) });
    }, 320);
    return () => window.clearTimeout(timer);
  }, [replying, drill, mixed, edges, progress, mode, onUpdate, state, path]);

  function update(changes: Partial<OpeningBookmark>) {
    onUpdate({ ...state, ...changes, at: openingTimestamp(state.at) });
  }

  function wrong(text: string) {
    setFeedback({ attempt: state.attemptId, text, wrong: true });
    update({ wrong: state.wrong + 1, errors: state.errors + 1 });
  }

  function play(point: Position) {
    if (solved || replying) return;
    if (task) {
      const candidate = task.answers.find(({ at }) => samePoint(displayPoint(course, at, orientation), point));
      if (!candidate) {
        wrong(line(task.feedback, locale));
        return;
      }
      setFeedback(null);
      update({ right: state.right + 1, answer: candidate.at });
      return;
    }
    if (!drill) return;
    const result = inspectOpeningMove(course, position, openingNode(root, path), edges, point, orientation, setup);
    switch (result.kind) {
      case "accepted":
        setFeedback(phase === "guided" ? { attempt: state.attemptId, text: line(result.edge.step.comment, locale) } : null);
        update({ path: [...path, result.edge.step.at], right: state.right + 1, hint: 0 });
        break;
      case "illegal": wrong(copy.illegal); break;
      case "other-line":
        wrong(result.rating === "alternative" ? copy.alternative : result.rating === "situational" ? copy.situational : copy.other);
        break;
      case "uncovered": wrong(copy.unknown); break;
      default: wrong(line(result.comment, locale));
    }
  }

  function continueLesson() {
    setFeedback(null);
    const variant = drill ? practiceResult(course, root, drill, path) : task?.variant;
    const role = drill?.role ?? task?.role ?? "invader";
    const attempt: OpeningAttempt | undefined = solved && variant ? {
      id: state.attemptId, lesson: lesson.id, variant, role, right: state.right, wrong: state.wrong, hints: state.hints,
      phase: task ? "transfer" : training ? "training" : phase === "guided" ? "guided" : "independent", at: openingTimestamp(),
      ...(drill && (drill.endAfter !== undefined || drill.prefix?.length) ? { partial: true as const } : {}),
      ...(task ? { task: index } : {}),
    } : undefined;
    if (training) onUpdate({ ...state, phase: "complete", at: openingTimestamp(state.at) }, attempt);
    else onUpdate(advanceOpening(lesson, state), attempt);
  }

  const title = training ? copy.training : line(lesson.title, locale);
  const focus = training && !drill?.mixed ? course.variants.find(({ id }) => id === drill?.variants[0]) : undefined;
  const trainerText = frame ? line(frame.comment, locale)
    : answer ? line(answer.comment, locale)
      : activeFeedback?.text ?? (task ? line(task.prompt, locale) : solved ? copy.solved : replying ? copy.reply : copy.rolePrompt);
  const unlocked = course.variants.filter(({ unlockedBy }) => unlockedBy === lesson.id);
  const unsure = !training && (state.errors || state.helps) ? progress.attempts
    .filter((attempt) => attempt.lesson === lesson.id && (attempt.wrong || attempt.hints))
    .sort((left, right) => (right.wrong * 2 + right.hints) - (left.wrong * 2 + left.hints))[0] : undefined;
  const unsureVariant = course.variants.find(({ id }) => id === unsure?.variant);
  const completed = course.lessons.filter(({ id }) => progress.completed.includes(id)).length;
  const walkthrough = frame ? index + 1 : drill && !training ? index + 1 : task ? index + 1 : 0;
  const steps = frame ? lesson.theory.length : phase === "guided" || phase === "independent" ? lesson[phase].length : task ? lesson.transfer.length : 0;

  return <section className="opening-player" data-opening-phase={phase} data-opening-index={index}>
    <button className="learn-text-button opening-back" onClick={onBack} type="button">
      <ArrowLeft aria-hidden="true" size={17} />{training ? copy.training : copy.backToCourse}
    </button>
    <header className="opening-player-heading">
      <h1>{title}</h1>
      <p>{training ? copy.modes[training.mode] : copy.phases[phase]}{walkthrough && steps > 1 ? ` · ${walkthrough}/${steps}` : ""}
        {focus ? ` · ${line(focus.title, locale)}` : ""}</p>
    </header>
    {phase === "complete" ? <div className="opening-summary">
      <LearnTeacher tone="success" announce><p>{training ? copy.trainingDone : line(lesson.goal, locale)}</p></LearnTeacher>
      {!training ? <p>{copy.count(completed, course.lessons.length)}</p> : null}
      <p>{copy.result(state.errors, state.helps)}</p>
      {unsure && unsureVariant ? <p>{copy.reviewFocus} · {line(unsureVariant.title, locale)} · {copy.roles[unsure.role]}</p> : null}
      {!training && unlocked.length ? <div><h2>{copy.recentlyUnlocked}</h2>
        <ul>{unlocked.map((variant) => <li key={variant.id}>{line(variant.title, locale)}</li>)}</ul>
      </div> : null}
      <div className="opening-actions">
        <button className={`button button--${onNext ? "secondary" : "primary"}`} onClick={onRepeat} type="button">{training ? copy.anotherRound : copy.repeat}</button>
        {onNext ? <button className="button button--primary" onClick={onNext} type="button">{copy.nextLesson}<ArrowRight aria-hidden="true" size={16} /></button> : null}
      </div>
    </div> : <div className="opening-lesson-layout">
      <div className="opening-board">
        <InteractiveLearnBoard board={position.board} locale={locale} showStarPoints
          onPoint={drill || task ? play : undefined} disabled={replying || solved}
          previewColor={player} lastMove={position.moves.at(-1)?.position}
          emphasis={hintPoint ? [hintPoint] : map(marks?.emphasis)}
          group={map(marks?.group)} liberties={map(marks?.liberties)} territory={map(marks?.territory)}
          selected={answer && task?.mark ? [displayPoint(course, answer.at, orientation)] : undefined}
          arrows={marks?.arrows?.map(([from, to]) => [displayPoint(course, from, orientation), displayPoint(course, to, orientation)])} />
      </div>
      <div className="opening-lesson-controls">
        {assignedRole ? <p className="opening-turn" data-opening-role={assignedRole} data-opening-moves={moveCount}>
          <span aria-hidden="true" className={`opening-stone is-${player}`} />{copy.roles[assignedRole]} · {copy.color(player)}
        </p> : null}
        <LearnTeacher tone={activeFeedback?.wrong ? "correction" : solved ? "success" : "neutral"} announce>
          {task && activeFeedback?.wrong ? <p>{line(task.prompt, locale)}</p> : null}
          <div className={activeFeedback?.wrong ? "learn-player__feedback" : undefined}><p>{trainerText}</p></div>
          {hintText ? <p className="learn-player__hint">{hintText}</p> : null}
        </LearnTeacher>
        <div className="opening-actions">
          {frame ? <>
            <button aria-label={copy.previous} className="button button--secondary opening-arrow" disabled={index === 0}
              onClick={() => update({ index: index - 1 })} type="button"><ArrowLeft aria-hidden="true" size={19} /></button>
            <button aria-label={index === lesson.theory.length - 1 ? copy.beginPractice : copy.next} className="button button--primary"
              onClick={continueLesson} type="button">
              {index === lesson.theory.length - 1 ? copy.beginPractice : copy.next}<ArrowRight aria-hidden="true" size={18} />
            </button>
          </> : <>
            {phase === "guided" && !solved ? <button className="button button--secondary" disabled={replying || state.hint >= 4}
              onClick={() => update({ hint: state.hint + 1, hints: state.hints + 1, helps: state.helps + 1 })} type="button">
              <Lightbulb aria-hidden="true" size={17} />{state.hint ? copy.hintLevel(state.hint) : copy.hint}
            </button> : null}
            {solved ? <button className="button button--primary" onClick={continueLesson} type="button">
              {!training && task && index === lesson.transfer.length - 1 ? copy.finish : copy.continue}
              <ArrowRight aria-hidden="true" size={17} />
            </button> : null}
          </>}
        </div>
      </div>
    </div>}
  </section>;
}
