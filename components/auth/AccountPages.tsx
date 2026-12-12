import { AppShell } from "@/components/layout/AppShell";
import { FriendsHub } from "@/components/friends/FriendsHub";
import { LearnSections } from "@/components/learn/LearnSections";
import { TrainingGame } from "@/components/learn/TrainingGame";
import { SettingsView } from "@/components/settings/SettingsView";
import { ProfileView } from "@/components/profile/ProfileView";
import { AnalysisReview } from "@/components/review/AnalysisReview";
import { ReviewGuide } from "@/components/review/ReviewGuide";
import { requireAccountPage } from "@/lib/auth/pageAccess";
import { safeAccountReturnPath } from "@/lib/auth/returnPath";
import type { Locale } from "@/lib/i18n/config";
import { friendQrPath } from "@/lib/friends/qrLink";

export async function AccountProfilePage({ locale }: { locale: Locale }) {
  await requireAccountPage("/profile", locale);
  return <AppShell><ProfileView tournamentTrophies /></AppShell>;
}

export async function AccountSettingsPage({ locale }: { locale: Locale }) {
  await requireAccountPage("/profile/settings", locale);
  return <AppShell><SettingsView /></AppShell>;
}

export async function AccountFriendsPage({ locale, qr }: { locale: Locale; qr?: string | string[] }) {
  const qrPath = typeof qr === "string" ? friendQrPath(qr) : null;
  await requireAccountPage(qrPath ?? "/friends", locale);
  return <AppShell><FriendsHub tournamentTrophies qrToken={qrPath && typeof qr === "string" ? qr : null} /></AppShell>;
}

export async function AccountLearnPage({ locale }: { locale: Locale }) {
  await requireAccountPage("/learn", locale);
  return <AppShell><LearnSections /></AppShell>;
}

export async function AccountTrainingGamePage({ locale }: { locale: Locale }) {
  await requireAccountPage("/learn/ai", locale);
  return <AppShell><TrainingGame /></AppShell>;
}

export async function AccountReviewPage({ locale }: { locale: Locale }) {
  await requireAccountPage("/review", locale);
  return <AppShell><ReviewGuide /></AppShell>;
}

export async function AccountGameReviewPage({
  gameId,
  locale,
}: {
  gameId: string;
  locale: Locale;
}) {
  const returnTo = safeAccountReturnPath(`/review/${gameId}`) ?? "/review";
  await requireAccountPage(returnTo, locale);
  return <AnalysisReview gameId={gameId} />;
}
