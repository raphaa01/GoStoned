import { CommunityRules } from "@/components/legal/CommunityRules";
import { ModerationBoard } from "@/components/moderation/ModerationBoard";
import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { lazy, useEffect, useMemo } from "react";
import { AuthProvider } from "@/components/auth/AuthProvider";
import { OAuthUsernameForm } from "@/components/auth/OAuthUsernameForm";
import { FriendsHub } from "@/components/friends/FriendsHub";
import { friendQrPath } from "@/lib/friends/qrLink";
import { TournamentHub } from "@/components/tournaments/TournamentHub";
import { getTournamentsCopy } from "@/lib/i18n/tournaments";
import { GameRoom } from "@/components/game/GameRoom";
import { BoardPlacementProvider } from "@/components/game/BoardPlacementProvider";
import { BoardDesignProvider } from "@/components/game/BoardDesignProvider";
import { SharedGameView } from "@/components/game/SharedGameView";
import { PlayWorkspace } from "@/components/game/PlayWorkspace";
import { I18nProvider, useI18n } from "@/components/i18n/I18nProvider";
import { LeaderboardView } from "@/components/leaderboard/LeaderboardView";
import { LearnSections } from "@/components/learn/LearnSections";
import { TrainingGame } from "@/components/learn/TrainingGame";
import { MobileLegalPage } from "./MobileLegalPage";
import { PuzzleWorkspace } from "@/components/puzzles/PuzzleWorkspace";
import { AnalysisReview } from "@/components/review/AnalysisReview";
import { ReviewGuide } from "@/components/review/ReviewGuide";
import { DEFAULT_LOCALE, isLocale, type Locale } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n/dictionary";
import { getMobileCopy } from "@/lib/i18n/mobile";
import { allowsMobileBackGesture } from "@/lib/mobile/navigationPolicy";
import { MobileAccountGate } from "./MobileAccountGate";
import { MobileAuthScreen } from "./MobileAuthScreen";
import { MobileHome } from "./MobileHome";
import { MobileSettings } from "./MobileSettings";
import { getSettingsCopy } from "@/lib/i18n/settings";
import { MobileProfile } from "./MobileProfile";
import { MobileShell } from "./MobileShell";
import { MobileSessionRefresh } from "./MobileSessionRefresh";
import { MobileSplash } from "./MobileSplash";
import { MobileCoachEntry, MobileCoachGate } from "./MobileCoachAccess";
import { LocalPlay, LocalPlayEntry } from "./LocalPlay";
import { GoClock } from "./GoClock";
import { setMobileLocale } from "./localePreference";
import { updateNativeChrome } from "./nativeChrome";
import { useHashScroll, usePathname, useRouter, useSearchParams } from "./next-navigation";
import { MobileThemeProvider } from "./theme";

const MobileReviewCoach = lazy(() => import("./MobileReviewCoach"));

function routeFor(pathname: string): { locale: Locale; route: string } {
  const parts = pathname.split("/").filter(Boolean);
  const locale = isLocale(parts[0]) ? parts.shift()! as Locale : DEFAULT_LOCALE;
  return { locale, route: `/${parts.join("/")}` };
}

function PushedScreen({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { locale } = useI18n();
  const copy = getMobileCopy(locale);
  return (
    <div className="mobile-pushed-screen">
      <button aria-label={copy.back} className="mobile-back-button" onClick={() => router.back()} type="button">
        <ChevronLeft aria-hidden="true" size={23} />
        <span>{copy.back}</span>
      </button>
      {children}
    </div>
  );
}

function NativeChromeHidden({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    updateNativeChrome({ activeRoute: null, tabs: [], type: "state", visible: false });
  }, []);
  return children;
}

function MobileRoute() {
  const pathname = usePathname();
  const search = useSearchParams();
  const { locale, route } = routeFor(pathname);
  const { dictionary, href } = useI18n();
  const copy = getMobileCopy(locale);
  const game = route.match(/^\/game\/([0-9a-f-]+)$/i);
  const review = route.match(/^\/review\/([0-9a-f-]+)$/i);
  const sharedGame = route.match(/^\/shared-game\/([0-9a-f-]+)$/i);
  const tournament = route.match(/^\/tournaments(?:\/([0-9a-f-]+))?$/i);
  const size = Number(search.get("size"));

  if (game) return <NativeChromeHidden><GameRoom key={game[1]} gameId={game[1]} tournamentNavigation="mobile" /></NativeChromeHidden>;
  if (route === "/play/local") return <NativeChromeHidden><LocalPlay /></NativeChromeHidden>;
  if (route === "/play/clock") return <NativeChromeHidden><GoClock /></NativeChromeHidden>;
  if (sharedGame) return <NativeChromeHidden><SharedGameView token={sharedGame[1]} /></NativeChromeHidden>;
  if (route === "/login" || route === "/register") {
    return <NativeChromeHidden><MobileAuthScreen mode={route === "/login" ? "login" : "register"} returnTo={search.get("returnTo")} oauthError={search.get("oauthError")} /></NativeChromeHidden>;
  }
  if (route === "/register/username") {
    return <NativeChromeHidden><main className="mobile-auth-screen" id="main-content"><OAuthUsernameForm returnTo={search.get("returnTo")} /></main></NativeChromeHidden>;
  }
  if (review) {
    return <NativeChromeHidden><AnalysisReview key={review[1]} gameId={review[1]} mobile Coach={MobileReviewCoach} /></NativeChromeHidden>;
  }

  let content: React.ReactNode;
  let showPlayAction = false;
  if (tournament) {
    content = <PushedScreen><MobileAccountGate returnTo={route} title={getTournamentsCopy(locale).title}>
      <TournamentHub id={tournament[1]} key={tournament[1] ?? "index"} mobile />
    </MobileAccountGate></PushedScreen>;
  } else switch (route) {
    case "/":
      content = <MobileHome />;
      showPlayAction = true;
      break;
    case "/play": content = <PushedScreen><PlayWorkspace initialSize={size === 13 || size === 19 ? size : 9} /><LocalPlayEntry /><MobileCoachEntry /></PushedScreen>; break;
    case "/play/coach": content = <PushedScreen><MobileCoachGate /></PushedScreen>; break;
    case "/profile": content = <PushedScreen><MobileAccountGate returnTo="/profile" title={copy.profile}><MobileProfile /></MobileAccountGate></PushedScreen>; break;
    case "/profile/settings": content = <PushedScreen><MobileAccountGate returnTo="/profile/settings" title={getSettingsCopy(locale).title}><MobileSettings /></MobileAccountGate></PushedScreen>; break;
    case "/friends": {
      const qrToken = search.get("qr");
      content = <PushedScreen><MobileAccountGate returnTo={friendQrPath(qrToken) ?? "/friends"} title={copy.friends}><FriendsHub tournamentTrophies="mobile" qrToken={qrToken} /></MobileAccountGate></PushedScreen>;
      break;
    }
    case "/learn": content = <div className="mobile-tab-screen mobile-learn-screen"><MobileAccountGate returnTo="/learn" title={dictionary.nav.learn}><LearnSections /></MobileAccountGate></div>; break;
    case "/learn/ai": content = <PushedScreen><TrainingGame /></PushedScreen>; break;
    case "/review": content = <div className="mobile-tab-screen mobile-review-screen"><MobileAccountGate returnTo="/review" title={dictionary.nav.review}><ReviewGuide /></MobileAccountGate></div>; break;
    case "/puzzles": content = <div className="mobile-tab-screen mobile-puzzle-screen"><PuzzleWorkspace initialMode={search.get("mode") === "practice" ? "practice" : "daily"} /></div>; break;
    case "/leaderboard": content = <div className="mobile-tab-screen mobile-leaderboard-screen"><LeaderboardView /></div>; break;
    case "/community-rules": content = <PushedScreen><CommunityRules /></PushedScreen>; break;
    case "/moderation": content = <PushedScreen><MobileAccountGate returnTo="/moderation" title="Moderation"><ModerationBoard /></MobileAccountGate></PushedScreen>; break;
    case "/privacy": content = <PushedScreen><MobileLegalPage pathname="/privacy" /></PushedScreen>; break;
    case "/impressum": content = <PushedScreen><MobileLegalPage pathname="/impressum" /></PushedScreen>; break;
    case "/delete-account": content = <PushedScreen><MobileLegalPage pathname="/delete-account" /></PushedScreen>; break;
    default: content = <section className="mobile-not-found">
      <h1>{dictionary.notFound.title}</h1>
      <p>{dictionary.notFound.description}</p>
      <Link className="button button--primary" href={href("/")}>{dictionary.notFound.action}</Link>
    </section>;
  }
  return <MobileShell showPlayAction={showPlayAction}>{content}</MobileShell>;
}

function MobileRoot() {
  const pathname = usePathname();
  useHashScroll();
  useEffect(() => {
    updateNativeChrome({ type: "navigation", canGoBack: allowsMobileBackGesture(pathname) });
  }, [pathname]);
  return <><MobileRoute /><MobileSplash /></>;
}

export function MobileApp() {
  const pathname = usePathname();
  const locale = useMemo(() => routeFor(pathname).locale, [pathname]);
  useEffect(() => { document.documentElement.lang = locale; }, [locale]);
  return (
    <I18nProvider changeLocale={setMobileLocale} dictionary={getDictionary(locale)} locale={locale}>
      <AuthProvider>
        <MobileSessionRefresh />
        <BoardDesignProvider><BoardPlacementProvider><MobileThemeProvider><MobileRoot /></MobileThemeProvider></BoardPlacementProvider></BoardDesignProvider>
      </AuthProvider>
    </I18nProvider>
  );
}
