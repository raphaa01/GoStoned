"use client";

import { RotateCcw } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { generateBrowserBotMove, generateCaptureGoMove, proposeJapaneseSettlement } from "@/lib/bot/browserBotClient";
import { GOSTONE_BOT_MODEL, type GoStoneJapaneseSettlementProposal } from "@/lib/bot/modelV1";
import { getGroup } from "@/lib/game/goEngine";
import type { BoardSize, Position } from "@/lib/game/types";
import { formatLearn, learnUiCopy } from "@/lib/learn/curriculum";
import { allGroups, createLearnGame, groupLiberties, passLearnMove, playLearnMove, pointKey, storedLearnMoves, learnReviewMoments, type LearnGamePosition } from "@/lib/learn/lessonEngine";
import { learnSettlementPreview, reachedLearnGameEnd, scoreLearnGame } from "@/lib/learn/gameScoring";
import { readLearnGameDraft, writeLearnGameDraft } from "@/lib/learn/gameDraft";
import { InteractiveLearnBoard } from "./InteractiveLearnBoard";
import { LearnTeacher } from "./LearnTeacher";

type LearnGameProps = Readonly<{
  mode: "capture" | "guided" | "beginner";
  locale: string;
  onComplete: (outcome: "won" | "lost" | "completed") => void;
  onRestart: () => void;
  boardSize?: BoardSize;
  draftKey: string;
  lastGameKey: string;
}>;
type GamePhase = "playing" | "scoring" | "finished";
type ScoredGame = ReturnType<typeof scoreLearnGame>;

function initialPosition(mode: LearnGameProps["mode"], size: BoardSize): LearnGamePosition {
  return mode === "capture" ? createLearnGame(5, [
    { x: 1, y: 1, color: "black" }, { x: 3, y: 3, color: "white" },
  ]) : createLearnGame(size);
}

export function LearnGame({ mode, locale, onComplete, onRestart, boardSize = 9, draftKey, lastGameKey }: LearnGameProps) {
  const copy = learnUiCopy(locale);
  const [initial] = useState(() => {
    const start = initialPosition(mode, boardSize);
    const draft = readLearnGameDraft(draftKey, start);
    if (!draft) {
      return { gameId: crypto.randomUUID(), position: start, phase: "playing" as GamePhase,
        deadStones: [], neutralSeeds: [], result: null };
    }
    let result: ScoredGame | null = null;
    let phase = draft.phase;
    if (phase === "finished" && mode !== "capture") {
      try {
        result = scoreLearnGame(draft.position.moves.map((move) => move.position),
          draft.deadStones, draft.neutralSeeds, boardSize);
      } catch {
        phase = "scoring";
      }
    }
    return { ...draft, phase, result };
  });
  const [gameId, setGameId] = useState(initial.gameId);
  const [position, setPosition] = useState(initial.position);
  const [phase, setPhase] = useState<GamePhase>(initial.phase);
  const [message, setMessage] = useState<string | null>(null);
  const [deadStones, setDeadStones] = useState<Position[]>(initial.deadStones);
  const [neutralSeeds, setNeutralSeeds] = useState<Position[]>(initial.neutralSeeds);
  const [marking, setMarking] = useState<"dead" | "neutral">("dead");
  const [result, setResult] = useState<ScoredGame | null>(initial.result);
  const [reviewIndex, setReviewIndex] = useState(0);
  const [botFailed, setBotFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [scoringBusy, setScoringBusy] = useState(false);
  const [proposal, setProposal] = useState<GoStoneJapaneseSettlementProposal | null>(null);
  const [proposalBusy, setProposalBusy] = useState(initial.phase === "scoring");
  const [showUncertain, setShowUncertain] = useState(false);
  const earlyPassSeen = useRef(false);
  const completionSent = useRef(false);

  const winner = mode === "capture" && phase === "finished"
    ? position.moves.at(-1)?.color
    : result?.score.outcome.kind === "points" ? result.score.outcome.winner : null;

  useEffect(() => {
    const draft = { gameId, position, phase, deadStones, neutralSeeds };
    writeLearnGameDraft(draftKey, draft);
    if (phase === "finished" && mode !== "capture") writeLearnGameDraft(lastGameKey, draft);
  }, [draftKey, lastGameKey, gameId, position, phase, deadStones, neutralSeeds, mode]);

  useEffect(() => {
    if (phase !== "finished" || completionSent.current || (mode === "capture" && winner !== "black")) return;
    completionSent.current = true;
    onComplete(winner === "black" ? "won" : winner === "white" ? "lost" : "completed");
  }, [mode, onComplete, phase, winner]);

  const dame = useMemo(() => {
    if (phase !== "scoring") return [];
    return learnSettlementPreview(position.board, deadStones).dame
      .filter((point) => !position.board[point.y][point.x]);
  }, [phase, position.board, deadStones]);

  useEffect(() => {
    if (phase !== "scoring") return;
    let cancelled = false;
    void proposeJapaneseSettlement({
      gameId, boardSize, board: position.board, moves: storedLearnMoves(position),
      komi: GOSTONE_BOT_MODEL.komi, targetRating: 600, gameVersion: position.moves.length,
    }).then((suggestion) => {
      if (!cancelled) setProposal(suggestion);
    }).catch(() => {
      // The learner can still make and confirm their own assessment.
    }).finally(() => {
      if (!cancelled) setProposalBusy(false);
    });
    return () => { cancelled = true; };
  }, [boardSize, gameId, phase, position]);

  const reset = () => {
    setGameId(crypto.randomUUID());
    setPosition(initialPosition(mode, boardSize));
    setPhase("playing");
    setMessage(null);
    setDeadStones([]);
    setNeutralSeeds([]);
    setResult(null);
    setReviewIndex(0);
    setBotFailed(false);
    setProposal(null);
    setProposalBusy(false);
    setShowUncertain(false);
    earlyPassSeen.current = false;
    completionSent.current = false;
    onRestart();
  };

  useEffect(() => {
    if (phase !== "playing" || position.turn !== "white") return;
    let cancelled = false;
    void (async () => {
      let advanced: LearnGamePosition | null = null;
      let captured: readonly Position[] = [];
      if (mode === "capture") {
        const point = await generateCaptureGoMove(position);
        const next = point ? playLearnMove(position, point) : null;
        if (point && !next?.ok) throw new Error("Illegal Capture Go reply");
        advanced = next?.ok ? next.position : passLearnMove(position);
        captured = next?.ok ? next.captured : [];
      } else {
        const excludedMoves: Position[] = [];
        for (let attempt = 0; attempt < 3; attempt += 1) {
          const action = await generateBrowserBotMove({
            gameId, boardSize, board: position.board, moves: storedLearnMoves(position),
            toMove: "white", komi: GOSTONE_BOT_MODEL.komi, targetRating: 600,
            gameVersion: position.moves.length, excludedMoves,
          });
          if (cancelled) return;
          if (action.kind === "pass") { advanced = passLearnMove(position); break; }
          const next = playLearnMove(position, action);
          if (next.ok) { advanced = next.position; break; }
          excludedMoves.push({ x: action.x, y: action.y });
        }
      }
      if (cancelled) return;
      if (!advanced) throw new Error("The bot could not find a legal move");
      setBotFailed(false);
      setPosition(advanced);
      if (mode === "capture" && captured.length > 0) {
        setPhase("finished");
        setMessage(copy.botCapturedFirst);
        return;
      }
      if (mode !== "capture" && advanced.consecutivePasses >= 2) {
        setPhase("scoring");
        setProposalBusy(true);
        setMessage(copy.bothPassed);
        return;
      }
      const atari = mode === "guided" && allGroups(advanced.board, "black")
        .some((group) => groupLiberties(advanced.board, group[0]).length === 1);
      setMessage(atari ? copy.groupInAtari : null);
    })().catch(() => {
      if (!cancelled) { setBotFailed(true); setMessage(copy.modelFailed); }
    });
    return () => { cancelled = true; };
  }, [boardSize, copy, gameId, mode, phase, position, retry]);

  const play = (point: Position) => {
    if (phase !== "playing" || position.turn !== "black") return;
    const next = playLearnMove(position, point);
    if (!next.ok) {
      setMessage(next.error === "suicide" ? copy.suicideMove : next.error === "ko" ? copy.koImmediate : copy.pointOccupied);
      return;
    }
    earlyPassSeen.current = false;
    setPosition(next.position);
    setMessage(null);
    if (mode === "capture" && next.captured.length > 0) {
      setPhase("finished");
      setMessage(copy.captureLearned);
    }
  };

  const pass = () => {
    if (phase !== "playing" || mode === "capture" || position.turn !== "black") return;
    if (mode === "guided" && learnSettlementPreview(position.board, []).dame.length > Math.ceil(boardSize * boardSize / 5) && !earlyPassSeen.current) {
      earlyPassSeen.current = true;
      setMessage(copy.openAreas);
      return;
    }
    const next = passLearnMove(position);
    setPosition(next);
    setMessage(null);
    if (next.consecutivePasses >= 2) {
      setPhase("scoring");
      setProposalBusy(true);
      setMessage(copy.bothPassed);
    }
  };

  const markPoint = (point: Position) => {
    if (phase !== "scoring" || scoringBusy) return;
    if (marking === "neutral") {
      if (position.board[point.y][point.x]) return;
      if (dame.some((candidate) => pointKey(candidate) === pointKey(point))) {
        setMessage(copy.dameAutomatic);
        return;
      }
      setNeutralSeeds((current) => current.some((p) => pointKey(p) === pointKey(point))
        ? current.filter((p) => pointKey(p) !== pointKey(point)) : [...current, point]);
    } else {
      if (!position.board[point.y][point.x]) return;
      const group = getGroup(position.board, point);
      const keys = new Set(deadStones.map(pointKey));
      const removing = group.every((p) => keys.has(pointKey(p)));
      setDeadStones(removing ? deadStones.filter((p) => !group.some((g) => pointKey(g) === pointKey(p)))
        : [...deadStones, ...group.filter((p) => !keys.has(pointKey(p)))]);
    }
    setMessage(null);
  };

  const finishScoring = async () => {
    if (scoringBusy) return;
    const moves = position.moves.map((move) => move.position);
    if (!reachedLearnGameEnd(moves, boardSize)) {
      setMessage(copy.scoreTooEarly);
      return;
    }
    setScoringBusy(true);
    try {
      const response = await fetch("/api/learn/game/score", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ moves, deadStones, neutralRegionSeeds: neutralSeeds, agreed: true, boardSize }),
      });
      const body = await response.json() as { result?: ScoredGame; code?: string };
      if (!response.ok || !body.result) {
        setMessage(body.code === "learn_invalid_dead" ? copy.invalidDead
          : body.code === "learn_invalid_neutral" ? copy.invalidNeutral
            : body.code === "learn_game_too_early" ? copy.scoreTooEarly : copy.scoreUnavailable);
        return;
      }
      setResult(body.result);
      setPhase("finished");
      setMessage(null);
    } catch { setMessage(copy.scoreUnavailable); }
    finally { setScoringBusy(false); }
  };

  const reviews = useMemo(() => mode !== "capture" && phase === "finished" ? learnReviewMoments(position) : [], [mode, phase, position]);
  const review = phase === "finished" ? reviews[reviewIndex] : null;
  const score = result?.score;
  const resultText = score?.outcome.kind === "points"
    ? `${score.outcome.winner === "black" ? copy.black : copy.white} +${score.outcome.margin}`
    : score ? copy.draw : null;

  return (
    <div className="learn-game">
      <div className="learn-game__status" aria-live="polite">
        <span className={`learn-game__stone is-${position.turn}`} aria-hidden="true" />
        <strong>{phase === "playing" ? position.turn === "black" ? copy.yourTurn : copy.botTurn
          : phase === "scoring" ? copy.markDead : resultText ?? (winner === "black" ? copy.won : copy.gameFinished)}</strong>
        {mode !== "capture" ? <small>{position.moves.length} {copy.moves}</small> : null}
      </div>
      <InteractiveLearnBoard
        board={review?.board ?? result?.board ?? position.board}
        disabled={phase === "finished" || scoringBusy || (phase === "playing" && position.turn !== "black")}
        group={review?.group ?? (phase === "scoring" && showUncertain ? proposal?.uncertainStones : undefined)}
        emphasis={review?.emphasis ?? (phase === "scoring" ? [...dame, ...neutralSeeds] : result?.dame)}
        interaction={phase === "scoring" ? marking === "dead" ? "stone" : "empty" : "empty"}
        lastMove={review?.lastMove ?? position.moves.at(-1)?.position ?? null}
        locale={locale} onPoint={phase === "scoring" ? markPoint : play} previewColor="black"
        selected={phase === "scoring" ? deadStones : []}
        blackTerritory={review ? [] : result?.blackTerritory}
        whiteTerritory={review ? [] : result?.whiteTerritory}
      />
      {message ? <LearnTeacher announce><p className="learn-game__message">{message}</p></LearnTeacher> : null}
      {botFailed ? <button className="button button--secondary" onClick={() => setRetry((current) => current + 1)} type="button">{copy.retryBot}</button> : null}
      {phase === "playing" && mode !== "capture" ? <div className="learn-game__actions"><button className="button button--secondary" onClick={pass} disabled={position.turn !== "black"} type="button">{copy.pass}</button></div> : null}
      {phase === "scoring" ? (
        <div className="learn-game__settlement">
          <LearnTeacher><p>{copy.settlementHelp}</p></LearnTeacher>
          <div className="learn-game__actions">
            <button aria-pressed={marking === "dead"} className="button button--secondary" onClick={() => setMarking("dead")} type="button">{copy.markDead}</button>
            <button aria-pressed={marking === "neutral"} className="button button--secondary" onClick={() => setMarking("neutral")} type="button">{copy.neutralPoints}</button>
          </div>
          {proposal ? <button className="button button--secondary" disabled={scoringBusy} onClick={() => {
            setDeadStones([...proposal.deadStones]);
            setNeutralSeeds([...proposal.neutralRegionSeeds]);
            setShowUncertain(true);
            setMessage(proposal.uncertainStones.length ? copy.reviewUncertain : copy.reviewMarks);
          }} type="button">{copy.applyScoreProposal}</button> : proposalBusy ? <p role="status">{copy.checkingScore}</p> : null}
          <button className="button button--primary" disabled={scoringBusy} onClick={() => void finishScoring()} type="button">{copy.confirmScore}</button>
          <button className="learn-text-button" disabled={scoringBusy} onClick={() => {
            setPosition((current) => ({ ...current, consecutivePasses: 0 }));
            setPhase("playing");
            setMessage(null);
            setDeadStones([]);
            setNeutralSeeds([]);
            setProposal(null);
            setProposalBusy(false);
            setShowUncertain(false);
          }} type="button">{copy.resumeGame}</button>
        </div>
      ) : null}
      {score ? <div className="learn-game__score">
        <span><small>{copy.black}</small><strong>{score.blackTotal}</strong>
          <small>{formatLearn(copy.scoreBreakdown, { territory: score.blackTerritory, prisoners: score.blackPrisonersFinal })}</small></span>
        <span><small>{copy.whiteWithKomi}</small><strong>{score.whiteTotal}</strong>
          <small>{formatLearn(copy.scoreBreakdown, { territory: score.whiteTerritory, prisoners: score.whitePrisonersFinal })} + {score.komi} {copy.komiLabel}</small></span>
        <p>{resultText}</p>
      </div> : null}
      {review ? <div className="learn-game__review">
        <strong>{formatLearn(copy.learningMoment, { current: reviewIndex + 1, total: reviews.length })}</strong>
        <LearnTeacher><p>{formatLearn(copy[review.kind], { count: review.count, coordinate: review.coordinate })}</p></LearnTeacher>
        {reviews.length > 1 ? <button className="button button--secondary" onClick={() => setReviewIndex((current) => (current + 1) % reviews.length)} type="button">{copy.nextMoment}</button> : null}
      </div> : null}
      {phase === "finished" && (mode !== "capture" || winner !== "black") ? <button className="learn-text-button" onClick={reset} type="button"><RotateCcw aria-hidden="true" size={16} /> {copy.tryAgain}</button> : null}
    </div>
  );
}
