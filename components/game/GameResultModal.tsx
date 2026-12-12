"use client";

import { Home } from "lucide-react";
import { type RefObject, useId, useRef, useState } from "react";
import { useI18n } from "@/components/i18n/I18nProvider";
import { ModalDialog } from "@/components/ui/ModalDialog";
import type { GameState } from "@/lib/game/types";
import { localizedGameResult } from "@/lib/game/gameAccessibility";
import { RatingLabel } from "@/components/rating/RatingLabel";
import { FinishedGameShareButton } from "./FinishedGameShareButton";
import { DeveloperTag } from "./DeveloperTag";

type GameResultModalProps = {
  game: GameState;
  open: boolean;
  playerKey: string;
  onHome: () => void;
  onAnalyze: () => void | Promise<void>;
  onPlayAgain: () => void;
  onViewBoard: () => void;
  finalFocusRef?: RefObject<HTMLElement | null>;
};

export function GameResultModal({
  game,
  open,
  playerKey,
  onHome,
  onAnalyze,
  onPlayAgain,
  onViewBoard,
  finalFocusRef,
}: GameResultModalProps) {
  const { dictionary, locale } = useI18n();
  const copy = dictionary.game;
  const titleId = useId();
  const descriptionId = useId();
  const playAgainButton = useRef<HTMLButtonElement>(null);
  const exitingRef = useRef(false);
  const [exiting, setExiting] = useState(false);
  const [reviewFailed, setReviewFailed] = useState(false);

  async function openReview() {
    setReviewFailed(false);
    try {
      await onAnalyze();
    } catch (error) {
      setReviewFailed(true);
      throw error;
    }
  }

  async function exitResult(action: () => void | Promise<void>) {
    if (exitingRef.current) return;
    exitingRef.current = true;
    setExiting(true);
    try {
      await action();
    } catch {
      exitingRef.current = false;
      setExiting(false);
    }
  }

  if (!open) return null;

  const draw = !game.winnerKey;
  const won = game.winnerKey === playerKey;
  const outcome = draw ? copy.draw : won ? copy.victory : copy.defeat;
  return (
    <ModalDialog
      backdropClassName="modal-backdrop--result"
      className={`result-modal ${draw ? "is-draw" : won ? "is-win" : "is-loss"}`}
      descriptionId={descriptionId}
      finalFocusRef={finalFocusRef}
      initialFocusRef={playAgainButton}
      onDismiss={exiting ? undefined : () => void exitResult(onViewBoard)}
      open={open}
      titleId={titleId}
    >
        <div className="result-modal-header">
          <div>
            <h2 id={titleId}>{outcome}</h2>
            <p id={descriptionId}>{localizedGameResult(game.result, copy)}</p>
          </div>
        </div>

        <div className="result-player-list">
          <div className={game.winnerKey === game.blackPlayerKey ? "is-winner" : ""}>
            <span className="player-stone player-stone--black" />
            <span>
              <strong>{game.blackPlayerName}</strong>
              {game.blackPlayerIsDeveloper ? <DeveloperTag /> : null}
              <small>{game.blackPlayerKey === playerKey ? copy.youBlack : copy.black}</small>
              {game.blackRating !== null && game.blackRating !== undefined
                ? <RatingLabel rating={game.blackRating} preference={game.ratingDisplayPreference ?? "both"} locale={locale} />
                : null}
            </span>
            {game.winnerKey === game.blackPlayerKey ? <b>{copy.winner}</b> : null}
          </div>
          <div className={game.winnerKey === game.whitePlayerKey ? "is-winner" : ""}>
            <span className="player-stone player-stone--white" />
            <span>
              <strong>{game.whitePlayerName}</strong>
              {game.whitePlayerIsDeveloper ? <DeveloperTag /> : null}
              <small>{game.whitePlayerKey === playerKey ? copy.youWhite : copy.white}</small>
              {game.whiteRating !== null && game.whiteRating !== undefined
                ? <RatingLabel rating={game.whiteRating} preference={game.ratingDisplayPreference ?? "both"} locale={locale} />
                : null}
            </span>
            {game.winnerKey === game.whitePlayerKey ? <b>{copy.winner}</b> : null}
          </div>
        </div>

        {game.rated && game.viewerRatingChange !== null && game.viewerRatingChange !== undefined ? (
          <p className="result-rating-change">
            {dictionary.profile.ratingChange}: {game.viewerRatingChange > 0 ? "+" : ""}{Math.round(game.viewerRatingChange)}
          </p>
        ) : null}

        {game.finishReason === "score" && game.scoring ? (
          <section className="result-score-summary" aria-label={copy.agreedDetails}>
            <span><small>{copy.black}</small><strong>{game.scoring.preview.black}</strong></span>
            <span><small>{copy.white}</small><strong>{game.scoring.preview.white}</strong></span>
          </section>
        ) : null}

        <div className="result-actions">
          <button
            className="button button--primary result-primary result-home-action"
            disabled={exiting}
            onClick={() => void exitResult(onHome)}
            type="button"
          >
            <Home aria-hidden="true" size={18} />
            {copy.home}
          </button>
          <div className="result-secondary-actions">
            <button
              className="button button--secondary result-play-action"
              disabled={exiting}
              onClick={() => void exitResult(onPlayAgain)}
              ref={playAgainButton}
              type="button"
            >
              {copy.findAnother}
            </button>
            <button
              className="button button--secondary result-analysis-action"
              disabled={exiting}
              onClick={() => void exitResult(openReview)}
              type="button"
            >
              {dictionary.analysisReview.analyze}
            </button>
            {reviewFailed ? <p role="alert">{dictionary.analysisReview.failed}</p> : null}
          </div>
          <div className="result-details-actions">
            <button className="result-view-board" disabled={exiting} onClick={() => void exitResult(onViewBoard)} type="button">
              {copy.viewBoard}
            </button>
            <FinishedGameShareButton compact gameId={game.id} playerKey={playerKey} />
          </div>
          <span aria-atomic="true" aria-live="polite" className="sr-only" role="status">
            {exiting ? dictionary.common.pleaseWait : ""}
          </span>
        </div>
    </ModalDialog>
  );
}
