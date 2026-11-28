"use client";

import { ArrowLeft, ArrowRight, Check, Lightbulb, RotateCcw } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { boardHash } from "@/lib/game/goEngine";
import type { Board, Position } from "@/lib/game/types";
import { formatLearn, learnUiCopy, line, type LearnLesson } from "@/lib/learn/curriculum";
import { lessonBoardPresentation } from "@/lib/learn/presentation";
import { automaticReplyCount, continuesOwnTurn } from "@/lib/learn/lessonFlow";
import {
  boardFromStones,
  createLearnGame,
  passLearnMove,
  playLearnMove,
  replayLearnMoves,
  learnReviewMoments,
  samePoint,
  withLearnTurn,
  type LearnGamePosition,
} from "@/lib/learn/lessonEngine";
import { clearLearnGameDraft, readLatestLearnGame } from "@/lib/learn/gameDraft";
import { LearnGame } from "./LearnGame";
import { InteractiveLearnBoard } from "./InteractiveLearnBoard";
import { LearnTeacher } from "./LearnTeacher";

type LessonPlayerProps = Readonly<{
  lesson: LearnLesson;
  locale: string;
  initialStep: number;
  onBack: () => void;
  onStep: (step: number) => void;
  onComplete: (outcome?: "won" | "lost" | "completed") => void;
  gameDraftKey: string;
  lastGameKey: string;
}>;

function positionForStep(lesson: LearnLesson, stepIndex: number, previous?: LearnGamePosition | null): LearnGamePosition | null {
  const step = lesson.steps[stepIndex];
  if (!step.size) return null;
  if (step.continuePosition && previous?.board.length === step.size) {
    return withLearnTurn(previous, step.toPlay ?? previous.turn);
  }
  let position = withLearnTurn(createLearnGame(step.size, step.stones ?? []), step.toPlay ?? "black");
  if (step.koPreviousBoard) {
    const previous = boardFromStones(step.size, step.koPreviousBoard);
    position = { ...position, history: [boardHash(previous), boardHash(position.board)] };
  }
  return position;
}

export function LessonPlayer({ lesson, locale, initialStep, onBack, onStep, onComplete, gameDraftKey, lastGameKey }: LessonPlayerProps) {
  const copy = learnUiCopy(locale);
  let safeInitial = Math.min(Math.max(initialStep, 0), lesson.steps.length - 1);
  // Free placements cannot be reconstructed from a step number alone.
  // Resume their short sequence at its first placement, never on a blank "second stone" board.
  while (safeInitial > 0 && lesson.steps[safeInitial].continuePosition) safeInitial -= 1;
  const [stepIndex, setStepIndex] = useState(safeInitial);
  const [position, setPosition] = useState<LearnGamePosition | null>(() => positionForStep(lesson, safeInitial));
  const stepStart = useRef(position);
  const [replayIndex, setReplayIndex] = useState(0);
  const [replayPlaying, setReplayPlaying] = useState(false);
  const [selected, setSelected] = useState<Position[]>([]);
  const [solved, setSolved] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [wrong, setWrong] = useState(false);
  const [hint, setHint] = useState(false);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [gameOutcome, setGameOutcome] = useState<"won" | "lost" | "completed" | undefined>();
  const [continuation, setContinuation] = useState<{ positions: LearnGamePosition[]; shown: number } | null>(null);
  const [waitingForReply, setWaitingForReply] = useState(false);
  const replyTimer = useRef<number | null>(null);
  const step = lesson.steps[stepIndex];
  const [latestGame] = useState(() => lesson.steps.some((item) => item.useLatestGame)
    ? readLatestLearnGame(lastGameKey) : null);
  const replay = useMemo(() => {
    if (step.useLatestGame && latestGame) {
      const moves = latestGame.position.moves.map((move) => move.position);
      const moments = Object.fromEntries(learnReviewMoments(latestGame.position).map((moment) => {
        const values = { count: moment.count, coordinate: moment.coordinate };
        return [moment.moveNumber, {
          de: formatLearn(learnUiCopy("de")[moment.kind], values),
          en: formatLearn(learnUiCopy("en")[moment.kind], values),
        }];
      }));
      moments[moves.length] = { de: "Das ist die Endstellung deiner Übungspartie.", en: "This is the final position of your practice game." };
      return { moves, moments, initial: createLearnGame(latestGame.position.board.length) };
    }
    if (!step.replay || !step.size) return null;
    return { ...step.replay, initial: withLearnTurn(createLearnGame(step.size, step.stones), step.toPlay ?? "black") };
  }, [latestGame, step]);
  const replayFrames = useMemo(() => replay ? replayLearnMoves(replay.initial, replay.moves) : null, [replay]);
  const replayPosition = replayFrames?.[replayIndex];
  const replayEnd = (replayFrames?.length ?? 1) - 1;
  const replayCaption = replay?.moments?.[replayIndex];
  const nextMoment = Object.keys(replay?.moments ?? {}).map(Number).find((moment) => moment > replayIndex);

  useEffect(() => {
    if (!replayPlaying || replayIndex >= replayEnd) return;
    const timer = window.setTimeout(() => {
      setReplayIndex(replayIndex + 1);
      if (replayIndex + 1 >= replayEnd) setReplayPlaying(false);
    }, 700);
    return () => window.clearTimeout(timer);
  }, [replayEnd, replayIndex, replayPlaying]);

  useEffect(() => () => {
    if (replyTimer.current !== null) window.clearTimeout(replyTimer.current);
  }, []);

  const cancelReply = () => {
    if (replyTimer.current !== null) window.clearTimeout(replyTimer.current);
    replyTimer.current = null;
    setWaitingForReply(false);
  };

  const resetStep = (nextIndex = stepIndex, previous?: LearnGamePosition | null) => {
    cancelReply();
    const nextPosition = nextIndex === stepIndex && previous === undefined
      ? stepStart.current : positionForStep(lesson, nextIndex, previous);
    stepStart.current = nextPosition;
    setPosition(nextPosition);
    setSelected([]);
    setReplayIndex(0);
    setReplayPlaying(false);
    setSolved(false);
    setFeedback(null);
    setWrong(false);
    setHint(false);
    setFailedAttempts(0);
    setGameOutcome(undefined);
    setContinuation(null);
  };

  useEffect(() => {
    onStep(stepIndex);
  }, [onStep, stepIndex]);

  const board: Board | null = replayPosition?.board ?? position?.board ?? (step.size ? boardFromStones(step.size, step.stones ?? []) : null);
  const interactive = step.kind === "play" || step.kind === "select" || step.kind === "illegal";
  const targets = step.targets ?? [];
  const success = step.success ? line(step.success, locale) : copy.correct;

  const finishDecision = (after: LearnGamePosition) => {
    if (continuesOwnTurn(step, lesson.steps[stepIndex + 1])) {
      const next = stepIndex + 1;
      setStepIndex(next);
      resetStep(next, after);
      // Keep the consequence visible alongside the next instruction.
      setFeedback(success);
    } else {
      setPosition(after);
      setContinuation(null);
      setSolved(true);
      setFeedback(success);
    }
  };

  const handlePoint = (point: Position) => {
    if (!interactive || solved || continuation || replyTimer.current !== null || !position) return;
    const isTarget = targets.length === 0 || targets.some((target) => samePoint(target, point));
    if (!isTarget) {
      setFailedAttempts((count) => count + 1);
      setWrong(true);
      setFeedback(step.wrong ? line(step.wrong, locale) : copy.checkAgain);
      return;
    }

    if (step.kind === "select") {
      if (selected.some((chosen) => samePoint(chosen, point))) return;
      const next = [...selected, point];
      setSelected(next);
      setWrong(false);
      if (next.length === (step.selectionCount ?? targets.length)) {
        setSolved(true);
        setFeedback(success);
      } else {
        setFeedback(formatLearn(copy.markedCount, { done: next.length, total: step.selectionCount ?? targets.length }));
      }
      return;
    }

    const result = playLearnMove(position, point);
    if (step.kind === "illegal") {
      if (!result.ok && result.error === step.expectedError) {
        setSolved(true);
        setWrong(false);
        setFeedback(success);
      } else {
        setWrong(true);
        setFeedback(step.wrong ? line(step.wrong, locale) : copy.ruleNotShown);
      }
      return;
    }

    if (!result.ok) {
      setWrong(true);
      setFeedback(result.error === "suicide" ? copy.noLiberty : result.error === "ko" ? copy.koBlocked : copy.pointOccupied);
      return;
    }
    let after = result.position;
    const positions: LearnGamePosition[] = [];
    for (const reply of step.replies ?? []) {
      if (reply === null) { after = passLearnMove(after); positions.push(after); continue; }
      const played = playLearnMove(after, reply);
      if (!played.ok) throw new Error(`Invalid teaching reply in ${lesson.id}/${step.id}`);
      after = played.position;
      positions.push(after);
    }
    setWrong(false);
    const shown = automaticReplyCount(step);
    const showReply = () => {
      const visible = shown ? positions[shown - 1] : result.position;
      if (shown === positions.length) {
        finishDecision(visible);
      } else {
        setPosition(visible);
        setContinuation({ positions, shown });
        setSolved(false);
        setFeedback(step.replyExplanations?.[shown] ? line(step.replyExplanations[shown], locale) : copy.watchContinuation);
      }
    };
    if (shown) {
      // Keep the learner's move visible before an authored reply can capture it.
      setPosition(result.position);
      setFeedback(null);
      setWaitingForReply(true);
      replyTimer.current = window.setTimeout(() => {
        replyTimer.current = null;
        setWaitingForReply(false);
        showReply();
      }, 2_000);
    } else showReply();
  };

  const showNextMove = () => {
    if (!continuation) return;
    const shown = continuation.shown + 1;
    setPosition(continuation.positions[shown - 1]);
    if (shown === continuation.positions.length) {
      finishDecision(continuation.positions[shown - 1]);
    } else {
      setContinuation({ ...continuation, shown });
      setFeedback(step.replyExplanations?.[shown] ? line(step.replyExplanations[shown], locale) : copy.watchContinuation);
    }
  };

  const advance = () => {
    if (replyTimer.current !== null) return;
    if (stepIndex < lesson.steps.length - 1) {
      const next = stepIndex + 1;
      setStepIndex(next);
      resetStep(next, position);
      return;
    }
    if (gameOutcome) clearLearnGameDraft(gameDraftKey);
    onComplete(gameOutcome);
  };

  const canAdvance = step.kind === "info" || solved;
  const mayRevealTargets = (step.kind === "play" || step.kind === "illegal") && targets.length > 0 && failedAttempts >= 3;
  const presentation = lessonBoardPresentation(step, {
    solved, wrong, hint, failedAttempts, lastMove: replayPosition ? replayPosition.moves.at(-1)?.position ?? null : position?.moves.at(-1)?.position ?? null,
  });
  const boardInteraction = step.kind === "select" ? step.selectFrom ?? "any" : "empty";

  const gameMode = step.kind === "capture-game" ? "capture"
    : step.kind === "guided-game" ? "guided"
      : step.kind === "beginner-game" ? "beginner" : null;
  const stepMode = waitingForReply ? "reply" : solved ? "solved" : continuation || step.kind === "info" ? "info" : gameMode ? "game" : "action";
  const task = step.task ? line(step.task, locale) : null;
  const turn = step.kind === "play" || step.kind === "illegal"
    ? step.toPlay === "white" ? copy.yourWhiteTurn : copy.yourBlackTurn
    : gameMode ? copy.practiceGameHelp : null;

  return (
    <article className="learn-player" data-board-step={Boolean(board && !gameMode)} data-mode={stepMode} data-step-id={step.id} data-player-color={step.toPlay ?? "black"}>
      <header className="learn-player__topbar">
        <button className="learn-text-button" onClick={() => { cancelReply(); onBack(); }} type="button"><ArrowLeft aria-hidden="true" size={17} /> {copy.learningPath}</button>
        <span>{stepIndex + 1} / {lesson.steps.length}</span>
      </header>

      <div className="learn-player__heading">
        <h1>{line(lesson.title, locale)}</h1>
        <LearnTeacher tone={wrong ? "correction" : solved ? "success" : "neutral"}>
          {!solved && !continuation ? <>
            <p>{line(step.body, locale)}</p>
            {!waitingForReply && (task || turn) ? <strong className="learn-teacher__task">{task ?? turn}</strong> : null}
          </> : null}
          {replayCaption ? <p role="status">{line(replayCaption, locale)}</p> : null}
          {waitingForReply ? <p className="learn-teacher__task" role="status">{copy.opponentReply}</p> : null}
          {feedback ? (
            <div aria-live="polite" className={`learn-player__feedback${wrong ? " is-wrong" : solved ? " is-success" : ""}`} role="status">
              {solved ? <Check aria-hidden="true" size={17} /> : null}<p>{feedback}</p>
            </div>
          ) : null}
          {hint && step.hint && !solved ? <p className="learn-player__hint"><Lightbulb aria-hidden="true" size={16} /> {line(step.hint, locale)}</p> : null}
        </LearnTeacher>
      </div>

      <div className={`learn-player__workspace${gameMode ? " is-game" : ""}`}>
        {gameMode ? (
          <LearnGame
            key={`${lesson.id}:${step.id}`}
            locale={locale}
            mode={gameMode}
            boardSize={step.gameSize}
            draftKey={gameDraftKey}
            lastGameKey={lastGameKey}
            onRestart={() => {
              setGameOutcome(undefined);
              setSolved(false);
              setFeedback(null);
            }}
            onComplete={(outcome) => {
              setGameOutcome(outcome);
              setSolved(true);
              setFeedback(gameMode === "capture" ? copy.challengeComplete : copy.fullGameComplete);
            }}
          />
        ) : board ? (
          <div className="learn-player__board-area">
            <InteractiveLearnBoard
              board={board}
              disabled={!interactive || solved || waitingForReply || Boolean(continuation)}
              emphasis={presentation.emphasis}
              group={presentation.group}
              interaction={boardInteraction}
              lastMove={presentation.lastMove}
              liberties={step.kind === "select" && solved ? targets : []}
              locale={locale}
              onPoint={handlePoint}
              previewColor={step.toPlay ?? "black"}
              selected={selected}
              territory={presentation.territory}
            />
          </div>
        ) : null}

        <div className="learn-player__controls">
          {step.kind === "pass" && !solved ? (
            <button
              className="button button--primary"
              onClick={() => {
                if (position) {
                  let next = passLearnMove(position);
                  for (let reply = 0; reply < (step.replies?.length ?? 0); reply++) next = passLearnMove(next);
                  setPosition(next);
                }
                setSolved(true);
                setFeedback(success);
              }}
              type="button"
            >
              {copy.pass}
            </button>
          ) : null}

          {step.choice && !solved ? (
            <div className="learn-game__actions">
              {step.choice.options.map((option, index) => <button className="button button--secondary" key={index} onClick={() => {
                const correct = index === step.choice?.answer;
                setWrong(!correct);
                setSolved(correct);
                setFeedback(correct ? success : step.wrong ? line(step.wrong, locale) : copy.checkAgain);
              }} type="button">{line(option, locale)}</button>)}
            </div>
          ) : null}
          {replayFrames ? (
            <div className="learn-game__actions">
              <span aria-live={replayPlaying ? "off" : "polite"}>{formatLearn(copy.replayProgress, { move: replayIndex, total: replayEnd })}
                {replayPosition?.moves.at(-1)?.position === null ? ` · ${copy.replayPass}` : null}</span>
              <button className="button button--secondary" disabled={replayIndex === 0} onClick={() => {
                setReplayPlaying(false);
                setReplayIndex(replayIndex - 1);
              }} type="button">{copy.replayPrevious}</button>
              <button className="button button--secondary" onClick={() => {
                if (replayIndex === replayEnd) setReplayIndex(0);
                setReplayPlaying(!replayPlaying);
              }} type="button">{replayPlaying ? copy.replayPause : copy.replayPlay}</button>
              <button className="button button--secondary" disabled={replayIndex === replayEnd} onClick={() => {
                setReplayPlaying(false);
                setReplayIndex(replayIndex + 1);
              }} type="button">{copy.replayNext}</button>
              {replay?.moments ? <button className="learn-text-button" onClick={() => {
                setReplayPlaying(false);
                setReplayIndex(nextMoment ?? 0);
              }} type="button">{nextMoment === undefined ? copy.replayStart : copy.replayNextMoment}</button> : null}
            </div>
          ) : null}
          <div className="learn-player__tools">
            {(step.hint || mayRevealTargets) && !solved ? (
              <button className="learn-text-button" disabled={waitingForReply} onClick={() => setHint((current) => !current)} type="button"><Lightbulb aria-hidden="true" size={15} /> {copy.hint}</button>
            ) : null}
            {(wrong || selected.length > 0 || solved || continuation || waitingForReply || step.continuePosition) && !gameMode ? (
              <button className="learn-text-button" onClick={() => resetStep()} type="button"><RotateCcw aria-hidden="true" size={15} /> {copy.restart}</button>
            ) : null}
          </div>

          <button className="button button--primary learn-player__next" disabled={waitingForReply || (!canAdvance && !continuation)} onClick={continuation ? showNextMove : advance} type="button">
            {continuation ? `${copy.showNextMove} (${continuation.shown + 1}/${continuation.positions.length})` : stepIndex === lesson.steps.length - 1 ? copy.completeLesson : copy.continue}
            <ArrowRight aria-hidden="true" size={17} />
          </button>
        </div>
        {step.links ? <nav className="learn-game__actions" aria-label={copy.keepPracticing}>{step.links.map((destination) => <a className="button button--secondary" href={`/${locale}/${destination}`} key={destination}>{destination === "review" ? copy.reviewOwnGame : destination === "puzzles" ? copy.boardPuzzles : copy.playGame}</a>)}</nav> : null}
      </div>
    </article>
  );
}
