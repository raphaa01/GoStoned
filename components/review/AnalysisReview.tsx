"use client";

import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, LoaderCircle, Pause, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Suspense, type ComponentType, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import { useI18n } from "@/components/i18n/I18nProvider";
import { LearnTeacher } from "@/components/learn/LearnTeacher";
import { ApiRequestError, readApi } from "@/lib/client/api";
import { assertResponseActor } from "@/lib/client/identityAuthority";
import { localizedApiError } from "@/lib/i18n/dictionary";
import { getMobileAnalysisCopy } from "@/lib/i18n/mobileAnalysis";
import { getMobileReviewCopy, getReviewExperienceCopy } from "@/lib/i18n/reviewExperience";
import { isKeyReviewMove, nextReviewMove, reviewPlayerSummary, REVIEW_CLASSIFICATIONS } from "@/lib/analysis/reviewSummary";
import { EXPECTED_PLAYER_HEADER } from "@/lib/auth/playerBinding";
import type { AnalysisJobView, MoveAnalysis } from "@/lib/analysis/types";
import { toGtpCoordinate } from "@/lib/analysis/coordinates";
import {
  ANALYSIS_PRICE_OPTIONS,
  type AnalysisPriceOption,
} from "@/lib/analysis/priceVote";
import {
  fixedColorScoreLead,
  fixedColorWinrates,
  formatWinrate,
  reviewMoveComment,
} from "@/lib/analysis/presentation";
import { replayMoves } from "@/lib/game/goEngine";
import type { Board, GameState } from "@/lib/game/types";
import type { MobileReviewStrength } from "@/lib/mobile/katagoContract";
import {
  preferNativeReviewResult,
  readNativeKataGoAnalysis,
  runNativeKataGoAnalysis,
  usesNativeKataGoAnalysis,
} from "@/lib/mobile/nativeKataGo";
import { withDeadline } from "@/lib/mobile/withDeadline";
import { safeAccountReturnPath } from "@/lib/auth/returnPath";
import { AnalysisBoard } from "./AnalysisBoard";
import styles from "./review.module.css";

type ResponseBody = { actor: string; game: GameState; analysis: AnalysisJobView | null };
type PriceVoteResponse = { actor: string; monthlyPriceEur: AnalysisPriceOption | null };
const REVIEW_MOVE_INTERVAL_MS = 160;
const REVIEW_STRENGTHS = ["quick", "standard", "high"] as const;

export type ReviewCoachProps = { game: GameState; move: MoveAnalysis; before: Board; after: Board; playing: boolean };
type ReviewProps = { gameId: string; mobile?: boolean; Coach?: ComponentType<ReviewCoachProps> };

function reviewSessionRejected(error: unknown): boolean {
  return error instanceof ApiRequestError && (error.status === 401 || error.code === "identity_changed");
}

export function AnalysisReview(props: ReviewProps) {
  const { user } = useAuth();
  return <PlayerAnalysisReview {...props} key={`${props.gameId}:${user?.playerKey ?? ""}`} />;
}

function PlayerAnalysisReview({ gameId, mobile = false, Coach }: ReviewProps) {
  const { user, loading, error: sessionError, refresh } = useAuth();
  const playerKey = user?.playerKey;
  const requestController = useRef<AbortController | null>(null);
  const { dictionary, href, locale } = useI18n();
  const copy = dictionary.analysisReview;
  const progressiveCopy = getMobileAnalysisCopy(locale);
  const experienceCopy = getReviewExperienceCopy(locale);
  const mobileCopy = getMobileReviewCopy(locale);
  const router = useRouter();
  const timelineRef = useRef<HTMLElement | null>(null);
  const [showSummary, setShowSummary] = useState(false);
  const [strength, setStrength] = useState<MobileReviewStrength>("quick");
  const [reviewStarted, setReviewStarted] = useState(!mobile);
  const [game, setGame] = useState<GameState | null>(null);
  const [analysis, setAnalysis] = useState<AnalysisJobView | null>(null);
  const [playback, setPlayback] = useState<{ move: number; target: number | null }>({ move: 1, target: null });
  const selectedMove = playback.move;
  const selectMove = useCallback((next: number | ((move: number) => number)) => {
    setPlayback(previous => ({ move: typeof next === "number" ? next : next(previous.move), target: null }));
  }, []);
  const [error, setError] = useState<string | null>(null);
  const [reauthenticate, setReauthenticate] = useState(false);
  const [requesting, setRequesting] = useState(false);
  const [quotaRetryAt, setQuotaRetryAt] = useState<Date | null>(null);
  const [supportPrice, setSupportPrice] = useState<AnalysisPriceOption | null>(null);
  const [supportPriceSaving, setSupportPriceSaving] = useState(false);
  const [supportPriceSaved, setSupportPriceSaved] = useState(false);
  const [supportPriceError, setSupportPriceError] = useState<string | null>(null);
  const nativeAnalysis = usesNativeKataGoAnalysis();

  const loadSupportPrice = useCallback(async () => {
    if (!playerKey) return;
    try {
      const response = await fetch("/api/analysis-price-vote", {
        cache: "no-store",
        headers: { [EXPECTED_PLAYER_HEADER]: playerKey },
      });
      const body = await readApi<PriceVoteResponse>(response);
      assertResponseActor(body.actor, playerKey);
      setSupportPrice(body.monthlyPriceEur);
      setSupportPriceSaved(body.monthlyPriceEur !== null);
      setSupportPriceError(null);
    } catch (requestError) {
      setSupportPriceError(localizedApiError(
        dictionary,
        requestError,
        dictionary.apiErrors.internal_error,
      ));
    }
  }, [dictionary, playerKey]);

  const saveSupportPrice = useCallback(async (monthlyPriceEur: AnalysisPriceOption) => {
    if (!playerKey || supportPriceSaving) return;
    const previousPrice = supportPrice;
    const previousSaved = supportPriceSaved;
    setSupportPrice(monthlyPriceEur);
    setSupportPriceSaving(true);
    setSupportPriceSaved(false);
    setSupportPriceError(null);
    try {
      const response = await fetch("/api/analysis-price-vote", {
        method: "POST",
        cache: "no-store",
        headers: {
          "Content-Type": "application/json",
          [EXPECTED_PLAYER_HEADER]: playerKey,
        },
        body: JSON.stringify({ monthlyPriceEur }),
      });
      const body = await readApi<PriceVoteResponse>(response);
      assertResponseActor(body.actor, playerKey);
      setSupportPrice(body.monthlyPriceEur);
      setSupportPriceSaved(true);
    } catch (requestError) {
      setSupportPrice(previousPrice);
      setSupportPriceSaved(previousSaved);
      setSupportPriceError(localizedApiError(
        dictionary,
        requestError,
        dictionary.apiErrors.internal_error,
      ));
    } finally {
      setSupportPriceSaving(false);
    }
  }, [dictionary, supportPrice, supportPriceSaved, supportPriceSaving, playerKey]);

  const load = useCallback(async (method: "GET" | "POST" | "OPEN" = "GET", level: MobileReviewStrength = "quick", reuse = false) => {
    if (!playerKey) return;
    requestController.current?.abort();
    const controller = new AbortController();
    requestController.current = controller;
    const isCurrent = () => !controller.signal.aborted && requestController.current === controller;
    const readGame = async <T extends { actor: string }>(path: string, requestMethod: "GET" | "POST") => {
      const request = fetch(path, {
        method: requestMethod,
        cache: "no-store",
        headers: { [EXPECTED_PLAYER_HEADER]: playerKey },
        signal: controller.signal,
      }).then(readApi<T>);
      const body = await withDeadline(request, 15_000, "Could not load the review in time.", controller.signal);
      assertResponseActor(body.actor, playerKey);
      return body;
    };
    let starting = method === "POST";
    if (method === "POST") {
      selectMove(move => move);
      setRequesting(true);
      setError(null);
    }
    setReauthenticate(false);
    try {
      const guestReviewPath = `/api/games/${gameId}/analysis/guest`;
      const isNotParticipant = (error: unknown) =>
        error instanceof ApiRequestError && error.code === "not_participant";
      const claimGuestReview = async () => {
        const body = await readGame<{ actor: string; claimed: boolean }>(guestReviewPath, "POST");
        return body.claimed;
      };
      if (nativeAnalysis) {
        const fetchGame = () => readGame<{ actor: string; game: GameState }>(`/api/games/${gameId}`, "GET");
        const fetchReview = () => fetchGame().catch(async (failure: unknown) => {
          if (!isNotParticipant(failure)) throw failure;
          const readGuestReview = () => readGame<{ actor: string; game: GameState }>(guestReviewPath, "GET");
          return readGuestReview().catch(async (guestFailure: unknown) => {
            if (!isNotParticipant(guestFailure) || !await claimGuestReview()) throw guestFailure;
            return readGuestReview();
          });
        });
        const body = await fetchReview().catch(async (failure: unknown) => {
          if (!reviewSessionRejected(failure) || !isCurrent()) throw failure;
          const currentUser = await refresh({ silent: true }).catch(() => undefined);
          if (!isCurrent() || currentUser?.playerKey !== playerKey) throw failure;
          return fetchReview();
        });
        if (!isCurrent()) return;
        if (body.game.status !== "finished") {
          throw new ApiRequestError(progressiveCopy.activeGame, { status: 409, code: "analysis_game_active" });
        }
        setGame(body.game);
        if (body.game.moves.length === 0) {
          setError(null);
          return;
        }
        if (mobile && method === "GET") {
          setError(null);
          return;
        }
        const saved = method === "POST" && !reuse ? null : await readNativeKataGoAnalysis(body.game, level);
        if (!isCurrent()) return;
        const cachedAtRequestedStrength = saved?.result?.moves.length === body.game.moves.length
          && (level === "quick" || saved.localRefinementComplete);
        if ((method === "POST" && !cachedAtRequestedStrength) || (method === "OPEN" && !saved)) {
          starting = true;
          setRequesting(true);
          const pendingAt = new Date().toISOString();
          setAnalysis(previous => ({
            id: `local:pending:${body.game.id}:${body.game.version}`,
            gameId: body.game.id,
            gameVersion: body.game.version,
            status: "running",
            attempts: 1,
            result: previous?.gameVersion === body.game.version ? previous.result : null,
            errorCode: null,
            createdAt: pendingAt,
            startedAt: pendingAt,
            completedAt: null,
          }));
          const next = await runNativeKataGoAnalysis(body.game, value => {
            if (isCurrent()) setAnalysis(previous => ({ ...value,
              result: preferNativeReviewResult(previous?.result ?? null, value.result),
            }));
          }, controller.signal, level);
          if (!isCurrent()) return;
          setAnalysis(previous => ({ ...next,
            result: preferNativeReviewResult(previous?.result ?? null, next.result),
          }));
        } else {
          setAnalysis(saved);
        }
        setError(null);
        return;
      }
      const requestAnalysis = (requestMethod: "GET" | "POST") =>
        readGame<ResponseBody>(`/api/games/${gameId}/analysis`, requestMethod);
      const initialMethod = method === "POST" ? "POST" : "GET";
      let body = await requestAnalysis(initialMethod).catch(async (failure: unknown) => {
        if (!isNotParticipant(failure) || !await claimGuestReview()) throw failure;
        return requestAnalysis(initialMethod);
      });
      if (!isCurrent()) return;
      setGame(body.game);
      if (method === "OPEN" && !body.analysis) {
        starting = true;
        setRequesting(true);
        body = await requestAnalysis("POST");
        if (!isCurrent()) return;
        setGame(body.game);
      }
      setAnalysis(body.analysis);
      setError(null);
    } catch (requestError) {
      if (!isCurrent()) return;
      if (
        starting
        && requestError instanceof ApiRequestError
        && requestError.code === "analysis_weekly_limit"
      ) {
        const retryAfter = requestError.retryAfterSeconds ?? 7 * 24 * 60 * 60;
        setQuotaRetryAt(new Date(Date.now() + retryAfter * 1_000));
        setError(null);
        void loadSupportPrice();
        return;
      }
      if (reviewSessionRejected(requestError)) {
        setError(null);
        setReauthenticate(true);
      } else {
        if (nativeAnalysis) setAnalysis(previous => previous?.status === "running"
          ? { ...previous, status: previous.result ? "completed" : "failed", progress: undefined }
          : previous);
        setError(requestError instanceof ApiRequestError && requestError.code === "analysis_game_active"
          ? progressiveCopy.activeGame
          : localizedApiError(dictionary, requestError, copy.failed));
      }
    } finally {
      if (isCurrent()) setRequesting(false);
      controller.abort();
    }
  }, [copy.failed, dictionary, gameId, loadSupportPrice, mobile, nativeAnalysis, playerKey, progressiveCopy.activeGame, refresh, selectMove]);

  const openReview = () => void load(mobile && !reviewStarted ? "GET" : "OPEN", strength);
  const startReview = () => {
    setReviewStarted(true);
    if (nativeAnalysis || !analysis || analysis.status === "failed") void load("POST", strength, nativeAnalysis);
  };
  const retryReview = () => void load(nativeAnalysis || analysis?.status === "failed" ? "POST" : "OPEN", strength);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(mobile ? "GET" : "OPEN"), 0);
    return () => {
      window.clearTimeout(timer);
      requestController.current?.abort();
    };
  }, [load, mobile]);
  useEffect(() => {
    if (!reviewStarted || nativeAnalysis || reauthenticate || error) return;
    if (analysis?.status !== "queued" && analysis?.status !== "running") return;
    const timer = window.setInterval(() => {
      if (!requestController.current || requestController.current.signal.aborted) void load();
    }, 2_500);
    return () => window.clearInterval(timer);
  }, [analysis?.status, error, load, nativeAnalysis, reauthenticate, reviewStarted]);

  const result = analysis?.result ?? null;
  const availableMoves = result?.moves.length ?? 0;
  const progress = analysis?.progress;
  const current = result?.moves[selectedMove - 1] ?? null;
  const board = useMemo(() => game ? replayMoves(game.boardSize, game.moves.slice(0, selectedMove)) : null, [game, selectedMove]);
  const boardBefore = useMemo(
    () => game ? replayMoves(game.boardSize, game.moves.slice(0, Math.max(0, selectedMove - 1))) : null,
    [game, selectedMove],
  );
  const evaluation = current ?? (result?.moves[0] ? { color: result.moves[0].color,
    winrateAfter: result.moves[0].winrateBefore, scoreLeadAfter: result.moves[0].scoreLeadBefore } : null);
  const winrates = evaluation ? fixedColorWinrates(evaluation) : null;
  const scoreLead = evaluation ? fixedColorScoreLead(evaluation) : null;
  const comment = !mobile && current && boardBefore && game ? reviewMoveComment(current, boardBefore, game.boardSize, locale) : null;
  const coachTone = current?.classification === "mistake" || current?.classification === "blunder" ? "correction"
    : current?.classification === "brilliant" ? "success" : "neutral";
  const atLastAvailableMove = selectedMove >= availableMoves;
  const waitingForMoves = atLastAvailableMove && analysis?.status === "running" && availableMoves < (game?.moveCount ?? 0);
  const playingMoves = playback.target !== null;
  const summaries = useMemo(() => result ? {
    black: reviewPlayerSummary(result.moves, "black"), white: reviewPlayerSummary(result.moves, "white"),
  } : null, [result]);
  const preliminary = Boolean(result && (analysis?.status !== "completed"
    || result.moves.length < (game?.moveCount ?? 0) || summaries?.black.preliminary || summaries?.white.preliminary));
  const exitReview = () => {
    selectMove(selectedMove);
    if (window.history.length > 1) router.back();
    else router.replace(href("/review"));
  };
  const advanceReview = () => {
    if (playingMoves) {
      selectMove(selectedMove);
    } else if (atLastAvailableMove) {
      setShowSummary(true);
    } else if (result) {
      setPlayback(previous => {
        const target = nextReviewMove(result.moves, previous.move);
        const move = Math.min(previous.move + 1, target);
        return { move, target: move < target ? target : null };
      });
    }
  };
  useEffect(() => {
    if (playback.target === null || showSummary || loading || reauthenticate) return;
    const end = Math.min(playback.target, availableMoves);
    // Schedule from each rendered position so the browser can show every move.
    const timer = window.setTimeout(() => {
      setPlayback(previous => {
        if (previous !== playback) return previous;
        const move = previous.move < end ? previous.move + 1 : previous.move;
        return { move, target: move < end ? end : null };
      });
    }, REVIEW_MOVE_INTERVAL_MS);
    return () => window.clearTimeout(timer);
  }, [availableMoves, loading, playback, reauthenticate, showSummary]);
  useEffect(() => {
    const strip = timelineRef.current;
    const active = strip?.querySelector<HTMLElement>('[aria-current="step"]');
    if (strip && active) strip.scrollTo({ left: strip.scrollLeft + active.getBoundingClientRect().left
      - strip.getBoundingClientRect().left - (strip.clientWidth - active.clientWidth) / 2, behavior: "instant" });
  }, [selectedMove, result?.moves.length, showSummary]);
  useEffect(() => {
    if (!reviewStarted || !availableMoves || showSummary) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || (event.target instanceof HTMLElement
        && event.target.closest("input, textarea, select, [contenteditable], .web-navigation"))) return;
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      selectMove((move) => event.key === "Home" ? 0 : event.key === "End" ? availableMoves
        : Math.max(0, Math.min(availableMoves, move + (event.key === "ArrowLeft" ? -1 : 1))));
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [availableMoves, reviewStarted, selectMove, showSummary]);
  const quotaReset = quotaRetryAt
    ? new Intl.DateTimeFormat(locale, { dateStyle: "long" }).format(quotaRetryAt)
    : null;
  const loginPath = href(`/login?returnTo=${encodeURIComponent(safeAccountReturnPath(`/review/${gameId}`) ?? "/review")}`);
  const finalMove = game?.moves.at(-1);
  const strengthHint = mobileCopy[`${strength}Hint`];
  return (
    <main className={`${styles.reviewWorkspace} review-workspace`} data-mobile-review={mobile || undefined} id="main-content" tabIndex={-1}>
      <header className={styles.reviewHeader}>
        <button aria-label={experienceCopy.back} onClick={exitReview} type="button"><ArrowLeft size={22} /></button>
        <h1>{showSummary ? experienceCopy.summary : experienceCopy.title}</h1>
        <span className={styles.reviewCounter}>{progress && analysis?.status === "running"
          ? <><LoaderCircle aria-hidden="true" className={styles.spin} size={13} /> {progressiveCopy.progress
            .replace("{done}", String(progress.completedMoves)).replace("{total}", String(progress.totalMoves))}</>
          : game ? `${game.boardSize}×${game.boardSize}` : ""}</span>
      </header>

      {loading ? (
        <div className={styles.reviewStatus}><LoaderCircle className={styles.spin} />…</div>
      ) : !user && sessionError ? (
        <div className={styles.reviewStatus}>
          <p role="alert">{sessionError}</p>
          <button className="button button--primary" onClick={() => void refresh().catch(() => undefined)} type="button">{copy.retry}</button>
        </div>
      ) : !user || reauthenticate ? (
        <div className={styles.reviewStatus}>
          <p role="status">{copy.signIn}</p>
          <Link className="button button--primary" href={loginPath}>{dictionary.auth.login}</Link>
          {reauthenticate && user ? <button className="button button--secondary" disabled={requesting}
            onClick={openReview} type="button">{copy.retry}</button> : null}
        </div>
      ) : error && !game ? (
        <div className={styles.reviewStatus}><p role="alert">{error}</p><button className="button button--primary" onClick={openReview} type="button">{copy.retry}</button></div>
      ) : !game || !board ? (
        <div className={styles.reviewStatus}><LoaderCircle className={styles.spin} />…</div>
      ) : mobile && !reviewStarted ? (
        <section className={styles.reviewSetup} aria-labelledby="review-final-position">
          <div className={styles.setupHeading}>
            <h2 id="review-final-position">{mobileCopy.finalPosition}</h2>
            <p>{game.blackPlayerName} · {game.whitePlayerName}{game.result ? ` · ${game.result}` : ""}</p>
            {error ? <p role="alert">{error}</p> : null}
          </div>
          <div className={styles.boardPanel}>
            <AnalysisBoard board={game.board} size={game.boardSize} label={mobileCopy.finalPosition}
              bestMoveLabel={progressiveCopy.bestMove}
              playedMove={finalMove ? toGtpCoordinate(game.boardSize, finalMove) : undefined} />
          </div>
          <div className={styles.setupActions}>
            {nativeAnalysis && game.moves.length > 0 ? (
              <fieldset className={styles.strength}>
                <legend>{mobileCopy.strength}</legend>
                <div>{REVIEW_STRENGTHS.map(level => (
                  <label key={level}><input name="analysis-strength" type="radio" value={level}
                    checked={strength === level} onChange={() => setStrength(level)} /><span>{mobileCopy[level]}</span></label>
                ))}</div>
                <small>{strengthHint}</small>
              </fieldset>
            ) : null}
            {game.moves.length ? <button className="button button--primary" data-review-start onClick={startReview} type="button">{mobileCopy.start}</button>
              : <p>{progressiveCopy.noMoves}</p>}
          </div>
        </section>
      ) : error && (!nativeAnalysis || !result) ? (
        <section className={styles.reviewStatus}>
          <p role="alert">{error}</p>
          <button
            className="button button--primary"
            disabled={requesting}
            onClick={retryReview}
            type="button"
          >
            {requesting ? <LoaderCircle className={styles.spin} size={17} /> : <RotateCcw size={17} />}
            {copy.retry}
          </button>
        </section>
      ) : quotaReset ? (
        <section className={styles.quotaPage}>
          <div className={styles.quotaIntro}>
            <span>{copy.limitKicker}</span>
            <h1>{copy.limitTitle}</h1>
            <p>{copy.limitBody}</p>
            <strong>{copy.limitReset.replaceAll("{date}", quotaReset)}</strong>
          </div>
          <fieldset className={styles.supportPoll}>
            <legend>{copy.supportTitle}</legend>
            <p>{copy.supportBody}</p>
            <span>{copy.supportQuestion}</span>
            <div>
              {ANALYSIS_PRICE_OPTIONS.map((price) => (
                <button
                  aria-pressed={supportPrice === price}
                  disabled={supportPriceSaving}
                  key={price}
                  onClick={() => void saveSupportPrice(price)}
                  type="button"
                >
                  {price} €
                </button>
              ))}
            </div>
            {supportPriceSaved ? <small>{copy.supportThanks}</small> : null}
            {supportPriceError ? <small role="alert">{supportPriceError}</small> : null}
          </fieldset>
          <Link className={styles.quotaBack} href={href("/review")}><ArrowLeft size={17} /> {copy.back}</Link>
        </section>
      ) : nativeAnalysis && game.moves.length === 0 ? (
        <section className={styles.reviewStatus}><p>{progressiveCopy.noMoves}</p></section>
      ) : !analysis ? (
        <section className={styles.reviewStatus}>
          {requesting ? <><LoaderCircle className={styles.spin} size={38} /><h1>{copy.running}</h1></> :
            <button className="button button--primary" onClick={() => void load("POST")} type="button">{copy.analyze}</button>}
        </section>
      ) : (analysis.status === "queued" || analysis.status === "running") && !result ? (
        <section className={styles.reviewStatus}><LoaderCircle className={styles.spin} size={38} /><h1>{analysis.status === "queued" ? copy.queued : copy.running}</h1><p className={styles.analysisNote}>{copy.runningNote}</p></section>
      ) : analysis.status === "failed" ? (
          <section className={styles.reviewStatus}><h1>{copy.failed}</h1><p>{analysis.errorCode}</p><button className="button button--primary" onClick={() => void load("POST", strength)} type="button"><RotateCcw size={17} /> {copy.retry}</button></section>
      ) : result && boardBefore && winrates && scoreLead ? (
        showSummary && summaries ? (
          <div className={styles.summaryPage} data-review-summary>
            <div className={styles.summaryPlayers}>
              {(["black", "white"] as const).map((color) => (
                <article key={color}>
                  <i aria-hidden="true" className={`${styles.playerStone} ${color === "black" ? styles.blackMetricStone : styles.whiteMetricStone}`} />
                  <strong>{color === "black" ? game.blackPlayerName : game.whitePlayerName}</strong>
                  <small>{color === "black" ? dictionary.game.black : dictionary.game.white}</small>
                  <span className={styles.winner}>{game.winnerKey === (color === "black" ? game.blackPlayerKey : game.whitePlayerKey)
                    ? experienceCopy.winner : game.winnerKey === null ? game.result : "\u00a0"}</span>
                  <b className={styles.accuracy} title={experienceCopy.accuracyHelp}>{summaries[color].accuracy?.toFixed(1) ?? "—"}</b>
                  <small title={experienceCopy.accuracyHelp}>{experienceCopy.accuracy}</small>
                </article>
              ))}
            </div>
            <section className={styles.summaryCounts} aria-label={experienceCopy.summary}>
              {REVIEW_CLASSIFICATIONS.map((classification) => (
                <div className={styles[classification]} key={classification}>
                  <strong>{summaries.black.counts[classification]}</strong>
                  <span>{copy.classifications[classification]}</span>
                  <strong>{summaries.white.counts[classification]}</strong>
                </div>
              ))}
            </section>
            <p className={styles.summaryNote} role={error ? "alert" : undefined}>{error ?? game.result}{preliminary ? ` · ${(mobile ? experienceCopy.reviewed : experienceCopy.partial)
              .replace("{done}", String(result.moves.length)).replace("{total}", String(game.moveCount))}` : ""}</p>
            <div className={styles.summaryActions}>
              <button onClick={() => setShowSummary(false)} type="button">{experienceCopy.returnToAnalysis}</button>
              {nativeAnalysis && analysis.status === "completed" && (error || result.moves.length < game.moveCount
                || (strength !== "quick" && analysis.localRefinementComplete === false)) ? (
                <button onClick={() => {
                  setShowSummary(false);
                  selectMove(1);
                  void load("POST", strength);
                }} type="button">{copy.retry}</button>
              ) : null}
              <button className={styles.nextMove} onClick={exitReview} type="button">{experienceCopy.done}</button>
            </div>
          </div>
        ) : (
          <div className={styles.reviewMain} data-review-player>
            <section className={styles.evaluation} aria-label={copy.winChance}>
              <div className={styles.evaluationLabels}>
                <span><i aria-hidden="true" className={`${styles.metricStone} ${styles.blackMetricStone}`} />{dictionary.game.black} <strong>{formatWinrate(winrates.black)}</strong></span>
                <strong>{scoreLead.points < 0.05 ? "±0" : `${scoreLead.color === "black" ? dictionary.game.black : dictionary.game.white} +${scoreLead.points.toFixed(1)}`}</strong>
                <span><i aria-hidden="true" className={`${styles.metricStone} ${styles.whiteMetricStone}`} />{dictionary.game.white} <strong>{formatWinrate(winrates.white)}</strong></span>
              </div>
              <div aria-hidden="true" className={styles.winrateBar}><span style={{ width: `${winrates.black * 100}%` }} /></div>
            </section>
            <section className={styles.moveAssessment} aria-busy={playingMoves} aria-live={mobile ? undefined : "polite"}>
              <LearnTeacher tone={coachTone}>
                <div className={styles.assessmentHeading}>
                  <span className={current?.classification ? styles[current.classification] : undefined}>{current?.classification
                    ? copy.classifications[current.classification] : current ? progressiveCopy.preview : experienceCopy.initial}</span>
                  {current ? <strong>{current.moveNumber}. {current.playedMove}</strong> : null}
                </div>
                {current?.bestMove && current.bestMove !== current.playedMove ? (
                  <div className={styles.assessmentDetails}>
                    <small>{progressiveCopy.bestMove}: {current.bestMove}</small>
                  </div>
                ) : null}
                {error ? (
                  <p role="alert">{error} <button className={styles.retryInline} disabled={requesting} onClick={() => void load("POST", strength)} type="button">{copy.retry}</button></p>
                ) : comment ? (
                  <p><b>{comment.generated ? experienceCopy.coach : experienceCopy.gameComment}</b> {comment.text}</p>
                ) : null}
                {Coach && current ? <Suspense fallback={null}><Coach game={game} move={current} before={boardBefore} after={board} playing={playingMoves} /></Suspense> : null}
              </LearnTeacher>
            </section>
            <section className={styles.boardPanel}>
              <AnalysisBoard board={board} bestMove={current?.bestMove ?? undefined} bestMoveLabel={progressiveCopy.bestMove} label={copy.boardLabel.replaceAll("{size}", String(game.boardSize))} playedMove={current?.playedMove} size={game.boardSize} />
            </section>
            <div className={styles.moveTimeline}>
              <button aria-label={copy.previous} disabled={selectedMove <= 0} onClick={() => selectMove(move => Math.max(0, move - 1))} type="button"><ChevronLeft size={20} /></button>
              <nav aria-label={copy.movesLabel} className={styles.moveStrip} ref={timelineRef}>
                {result.moves.map((move) => (
                  <button aria-current={move.moveNumber === selectedMove ? "step" : undefined}
                    data-key-move={isKeyReviewMove(move) || undefined}
                    key={move.moveNumber} onClick={() => selectMove(move.moveNumber)} type="button">
                    <small>{move.moveNumber}.</small><i aria-hidden="true" className={`${styles.metricStone} ${move.color === "black" ? styles.blackMetricStone : styles.whiteMetricStone}`} /><strong>{move.playedMove}</strong>
                  </button>
                ))}
              </nav>
              <button aria-label={copy.next} disabled={atLastAvailableMove} onClick={() => selectMove(move => Math.min(availableMoves, move + 1))} type="button"><ChevronRight size={20} /></button>
            </div>
            <div className={styles.moveControls}>
              <button aria-label={experienceCopy.first} className={styles.jumpMove} disabled={selectedMove <= 0} onClick={() => selectMove(0)} type="button"><ChevronsLeft size={19} /></button>
              <button className={styles.nextMove} disabled={!playingMoves && waitingForMoves} onClick={advanceReview} type="button">
                <span>{playingMoves ? experienceCopy.pauseReplay : waitingForMoves ? experienceCopy.nextMovesPending : atLastAvailableMove ? experienceCopy.summary : experienceCopy.nextKeyMove}</span>
                {playingMoves ? <Pause size={18} /> : !waitingForMoves ? <ArrowRight size={18} /> : null}
              </button>
              <button aria-label={experienceCopy.last} className={styles.jumpMove} disabled={atLastAvailableMove} onClick={() => selectMove(availableMoves)} type="button"><ChevronsRight size={19} /></button>
            </div>
          </div>
        )
      ) : null}
    </main>
  );
}
