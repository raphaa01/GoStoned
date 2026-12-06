"use client";

import {
  ArrowDownRight,
  ArrowUpRight,
  CalendarDays,
  Gamepad2,
  Minus,
  Pencil,
  Trophy,
  Settings,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import { useI18n } from "@/components/i18n/I18nProvider";
import { ProfileAvatar } from "@/components/profile/ProfileAvatar";
import { RatingHistoryChart } from "@/components/profile/RatingHistoryChart";
import { BoardDesignPicker } from "@/components/profile/BoardDesignPicker";
import { getSettingsCopy } from "@/lib/i18n/settings";
import { RatingLabel } from "@/components/rating/RatingLabel";
import { readApi } from "@/lib/client/api";
import { routeCacheKey } from "@/lib/client/routeCache";
import { useRouteResource } from "@/components/useRouteResource";
import type { Locale } from "@/lib/i18n/config";
import { localizedApiError } from "@/lib/i18n/dictionary";
import {
  DEFAULT_PROFILE_AVATAR_STYLE,
  type ProfileAvatarStyle,
} from "@/lib/profileAvatar";
import type {
  GlobalRatingSummary,
  PublicRatingPreferences,
  RatingHistoryEntry,
  RecentGame,
} from "@/lib/stats/statsService";
import { getRecentGameRatingPresentation } from "@/lib/stats/ratingPresentation";
import { getTournamentsCopy } from "@/lib/i18n/tournaments";
import { TrophyCase } from "@/components/tournaments/TrophyCase";

export type ProfileResponse = {
  rating?: GlobalRatingSummary;
  preferences?: PublicRatingPreferences;
  history?: RatingHistoryEntry[];
  recentGames?: RecentGame[];
  tournamentWins?: number;
  playerPuzzleRating?: number;
};

function signedRating(value: number) {
  const rounded = Math.round(value);
  return rounded > 0 ? `+${rounded}` : String(rounded);
}

function formatDate(value: string, locale: Locale) {
  return new Intl.DateTimeFormat(locale, {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

export function ProfileView({ tournamentTrophies = false }: { tournamentTrophies?: boolean | "mobile" } = {}) {
  const { user, loading, refresh } = useAuth();
  const { dictionary, href, locale } = useI18n();
  const copy = dictionary.profile;
  const settingsCopy = getSettingsCopy(locale);
  const loadProfile = useCallback(() => fetch("/api/profile", { cache: "no-store" }).then(readApi<ProfileResponse>), []);
  const resource = useRouteResource(user ? routeCacheKey("profile", user.playerKey) : null, loadProfile);
  const { rating, preferences, history = [], recentGames = [], tournamentWins } = resource.data ?? {};
  const loaded = resource.loaded;
  const error = resource.error ? localizedApiError(dictionary, resource.error, copy.loadFailed) : null;
  const [avatarPickerOpen, setAvatarPickerOpen] = useState(false);
  const [selectedAvatarStyle, setSelectedAvatarStyle] = useState<ProfileAvatarStyle>(DEFAULT_PROFILE_AVATAR_STYLE);
  const [avatarSaving, setAvatarSaving] = useState(false);
  const [avatarStatus, setAvatarStatus] = useState<string | null>(null);
  const avatarPickerId = useId();
  const avatarPickerTitleId = useId();
  const avatarTriggerRef = useRef<HTMLButtonElement>(null);
  const firstAvatarOptionRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!avatarPickerOpen) return;
    const frame = window.requestAnimationFrame(() => firstAvatarOptionRef.current?.focus());
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setSelectedAvatarStyle(user?.avatarStyle ?? DEFAULT_PROFILE_AVATAR_STYLE);
      setAvatarPickerOpen(false);
      avatarTriggerRef.current?.focus();
    }
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [avatarPickerOpen, user?.avatarStyle]);

  const saveAvatar = async () => {
    if (!user || avatarSaving || selectedAvatarStyle === user.avatarStyle) return;
    setAvatarSaving(true);
    setAvatarStatus(null);
    try {
      const response = await fetch("/api/profile/avatar", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ avatarStyle: selectedAvatarStyle }),
      });
      const body = await readApi<{ avatarStyle: ProfileAvatarStyle }>(response);
      setSelectedAvatarStyle(body.avatarStyle);
      await refresh({ silent: true });
      setAvatarPickerOpen(false);
      setAvatarStatus(copy.avatarSaved);
      avatarTriggerRef.current?.focus();
    } catch (requestError) {
      setAvatarStatus(localizedApiError(dictionary, requestError, copy.avatarSaveFailed));
    } finally {
      setAvatarSaving(false);
    }
  };

  const profileStatus = (
    <p aria-atomic="true" aria-live="polite" className="sr-only" role="status">
      {loading || !loaded ? copy.loading : copy.loadComplete}
    </p>
  );
  if (loading || !loaded) return <>{profileStatus}<div aria-hidden="true" className="profile-loading">{copy.loading}</div></>;
  if (!user) {
    return <>{profileStatus}<div aria-hidden="true" className="profile-loading">{copy.loading}</div></>;
  }

  const recentForm = recentGames.slice(0, 10);
  const change = rating?.ratingChange30Days ?? 0;
  const hasDistinctHandle = user.displayName.trim().toLocaleLowerCase()
    !== user.username.trim().toLocaleLowerCase();
  return <>
    {profileStatus}
    <header className="profile-header">
      <div className="profile-header__primary">
        <button
          aria-controls={avatarPickerId}
          aria-expanded={avatarPickerOpen}
          aria-label={copy.changeAvatar}
          className="profile-avatar-trigger"
          onClick={() => {
            setAvatarStatus(null);
            setSelectedAvatarStyle(user.avatarStyle);
            setAvatarPickerOpen((current) => !current);
          }}
          ref={avatarTriggerRef}
          type="button"
        >
          <ProfileAvatar size="lg" style={user.avatarStyle} />
          <span aria-hidden="true" className="profile-avatar-trigger__edit"><Pencil size={12} strokeWidth={2.2} /></span>
        </button>
        <div className="profile-header__identity">
          <h1>{user.displayName}</h1>
          {hasDistinctHandle ? <p className="profile-header__handle">@{user.username}</p> : null}
        </div>
      </div>
      <div className="profile-header__actions">
        <Link aria-label={settingsCopy.title} className="button button--secondary profile-settings-link" href={href("/profile/settings")}><Settings aria-hidden="true" size={20} /><span>{settingsCopy.title}</span></Link>
        <Link aria-label={copy.play} className="button button--primary profile-play-link" href={href("/play")}><Gamepad2 aria-hidden="true" size={18} /><span>{copy.play}</span></Link>
      </div>
    </header>
    <span aria-atomic="true" aria-live="polite" className="sr-only" role="status">{avatarStatus}</span>
    {avatarPickerOpen ? (
      <section aria-labelledby={avatarPickerTitleId} className="profile-avatar-picker" id={avatarPickerId}>
        <div className="profile-avatar-picker__heading">
          <h2 id={avatarPickerTitleId}>{copy.avatarPickerTitle}</h2>
        </div>
        <fieldset className="profile-avatar-options">
          <legend className="sr-only">{copy.avatarPickerTitle}</legend>
          <label className="profile-avatar-option">
            <input
              checked={selectedAvatarStyle === "kifu-classic"}
              name="profile-avatar-style"
              onChange={() => setSelectedAvatarStyle("kifu-classic")}
              ref={firstAvatarOptionRef}
              type="radio"
              value="kifu-classic"
            />
            <ProfileAvatar size="md" style="kifu-classic" />
            <span className="profile-avatar-option__copy"><strong>{copy.avatarKifuName}</strong><small>{copy.avatarKifuDescription}</small></span>
          </label>
          <label className="profile-avatar-option">
            <input
              checked={selectedAvatarStyle === "urushi-mon"}
              name="profile-avatar-style"
              onChange={() => setSelectedAvatarStyle("urushi-mon")}
              type="radio"
              value="urushi-mon"
            />
            <ProfileAvatar size="md" style="urushi-mon" />
            <span className="profile-avatar-option__copy"><strong>{copy.avatarUrushiName}</strong><small>{copy.avatarUrushiDescription}</small></span>
          </label>
        </fieldset>
        <div className="profile-avatar-picker__actions">
          <button
            className="button button--primary"
            disabled={avatarSaving || selectedAvatarStyle === user.avatarStyle}
            onClick={() => void saveAvatar()}
            type="button"
          >
            {avatarSaving ? copy.avatarSaving : copy.saveAvatar}
          </button>
          <button
            className="button button--secondary"
            disabled={avatarSaving}
            onClick={() => {
              setSelectedAvatarStyle(user.avatarStyle);
              setAvatarPickerOpen(false);
              setAvatarStatus(null);
              avatarTriggerRef.current?.focus();
            }}
            type="button"
          >
            {copy.cancelAvatar}
          </button>
          <span aria-live="polite" className="profile-avatar-picker__status" role="status">{avatarStatus}</span>
        </div>
      </section>
    ) : null}
    {error ? <div className="profile-error" role="alert">{error}</div> : null}

    {rating && preferences ? <>
      <section aria-label={copy.ratingsLabel} className="profile-performance">
        <div className="profile-performance__main">
          <article className="profile-rating-band">
            <span className="profile-rating-band__eyebrow">{dictionary.leaderboard.rating}</span>
            <RatingLabel
              locale={locale}
              preference={preferences.displayPreference}
              rating={rating.rating}
              variant="hero"
            />
            <p>{rating.ratedGameCount} {copy.games}</p>
            <strong className={change > 0 ? "is-positive" : change < 0 ? "is-negative" : ""}>
              {signedRating(change)} <small>{copy.last30Days}</small>
            </strong>
          </article>
          <div className="profile-rating-plot">
            <header>
              <h2>{copy.ratingOverTime}</h2>
              <span className="profile-period">{copy.last30Days}</span>
            </header>
            <RatingHistoryChart currentRating={rating.rating} history={history} preference={preferences.displayPreference} />
          </div>
        </div>
        <div className={`profile-metrics${tournamentWins !== undefined ? " has-tournament-wins" : ""}`}>
          <article><Trophy size={18} /><span>{copy.personalBest}</span><RatingLabel rating={rating.highestRating} preference={preferences.displayPreference} locale={locale} /></article>
          <article>{change > 0 ? <ArrowUpRight size={18} /> : change < 0 ? <ArrowDownRight size={18} /> : <Minus size={18} />}<span>{copy.ratingChange}</span><strong className={change > 0 ? "is-positive" : change < 0 ? "is-negative" : ""}>{signedRating(change)}</strong></article>
          {tournamentWins !== undefined ? <article><Trophy size={18} /><span>{getTournamentsCopy(locale).tournamentWins}</span><strong>{tournamentWins}</strong></article> : null}
          <article><CalendarDays size={18} /><span>{copy.recentForm}</span><div className="recent-form" aria-label={copy.recentFormLabel}>{recentForm.length ? recentForm.map((game) => <i className={`result-dot result-dot--${game.result}`} key={game.gameId}>{game.result === "win" ? copy.winShort : game.result === "loss" ? copy.lossShort : game.result === "draw" ? copy.drawShort : copy.noResultShort}</i>) : <strong>—</strong>}</div></article>
        </div>
      </section>
    </> : null}

    {tournamentTrophies ? <TrophyCase mobile={tournamentTrophies === "mobile"} /> : null}
    <BoardDesignPicker />
    <section className="profile-history" id="game-history">
      <div className="profile-history__heading"><h2>{copy.recentGames}</h2><span>{recentGames.length} {copy.shown}</span></div>
      {recentGames.length ? <div className="profile-history__list">{recentGames.slice(0, 12).map((game) => {
        const resultLabel = game.result === "win" ? copy.victory : game.result === "loss" ? copy.defeat : game.result === "draw" ? copy.draw : copy.noResult;
        const presented = getRecentGameRatingPresentation(game);
        const label = presented.kind === "unrated" ? copy.unrated : presented.kind === "rated" ? copy.rated : signedRating(presented.value);
        return <Link className="history-game" href={href(`/game/${game.gameId}`)} key={game.gameId}>
          <span className={`history-game__result history-game__result--${game.result}`}>{game.result === "win" ? copy.winShort : game.result === "loss" ? copy.lossShort : game.result === "draw" ? copy.drawShort : copy.noResultShort}</span>
          <div><strong>{resultLabel} {copy.versus} {game.opponentName}</strong><span>{formatDate(game.finishedAt, locale)} · {game.boardSize}×{game.boardSize} · {dictionary.timeControls[game.timeControl].name} · {game.gameResult ?? copy.completed}</span></div>
          <strong className={presented.kind === "change" && presented.value > 0 ? "is-positive" : presented.kind === "change" && presented.value < 0 ? "is-negative" : ""}>{label}</strong>
        </Link>;
      })}</div> : <div className="profile-history__empty">{copy.historyEmptyPrefix} {copy.historyEmptySuffix}</div>}
    </section>
  </>;
}
