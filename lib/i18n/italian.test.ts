import assert from "node:assert/strict";
import test from "node:test";
import { getDictionary } from "./dictionary";
import { LOCALES, preferredLocale } from "./config";
import { localizeHref, stripLocalePrefix, isRouteActive } from "./routing";
import { rootMetadata, pageMetadata } from "./metadata";
import { getMobileCopy } from "./mobile";
import { getLocalPlayCopy } from "./localPlay";
import { getMobileAnalysisCopy } from "./mobileAnalysis";
import { getReviewExperienceCopy, getMobileReviewCopy } from "./reviewExperience";
import { getFriendsCopy } from "./friends";
import { getFriendQrCopy } from "./friendQr";
import { getPrivacyCopy } from "./privacy";
import { getCommunityCopy } from "./community";
import { getAccountSecurityCopy } from "./accountSecurity";
import { getAccountDeletionCopy, accountDeletionLanguage } from "./accountDeletion";
import { getBeginnerGuideCopy } from "./beginnerGuide";
import { getTournamentsCopy } from "./tournaments";
import { learnUiCopy } from "@/lib/learn/curriculum";
import { chapterOneCopy } from "@/lib/learn/chapterOne";
import { openingsCopy } from "@/lib/learn/openingsCopy";

function leaves(value: unknown, path = ""): Map<string, string> {
  if (typeof value === "string") return new Map([[path, value]]);
  const result = new Map<string, string>();
  if (!value || typeof value !== "object") return result;
  for (const [key, child] of Object.entries(value)) {
    for (const entry of leaves(child, path ? `${path}.${key}` : key)) result.set(...entry);
  }
  return result;
}

function preservesCopy(source: unknown, target: unknown) {
  const english = leaves(source);
  const italian = leaves(target);
  assert.deepEqual([...italian.keys()].sort(), [...english.keys()].sort());
  for (const [path, original] of english) {
    const translated = italian.get(path)!;
    assert.ok(translated.trim(), path);
    const tokens = (text: string) => [...text.matchAll(/\{[^}]+\}/g)].map(([token]) => token).sort();
    assert.deepEqual(tokens(translated), tokens(original), path);
  }
  return { english, italian };
}

test("Italian translates the complete main catalogue and preserves interpolation", () => {
  const { english, italian } = preservesCopy(getDictionary("en"), getDictionary("it"));
  const translated = [...english].filter(([path, text]) => italian.get(path) !== text);
  assert.ok(translated.length > english.size * 0.9);
});

test("Italian UI catalogues cover website, app and account flows", () => {
  for (const getCopy of [
    getMobileCopy, getLocalPlayCopy, getMobileAnalysisCopy, getReviewExperienceCopy,
    getMobileReviewCopy, getFriendsCopy, getFriendQrCopy, getPrivacyCopy,
    getCommunityCopy, getAccountSecurityCopy, getAccountDeletionCopy,
    getBeginnerGuideCopy, getTournamentsCopy, learnUiCopy, chapterOneCopy, openingsCopy,
  ]) preservesCopy(getCopy("en"), getCopy("it"));
  assert.equal(getMobileCopy("it").settings, "Impostazioni");
  assert.equal(getFriendsCopy("it").nav, "Amici");
  assert.equal(accountDeletionLanguage("it"), "it");
});

test("Italian routing, browser language and metadata use it and it_IT", () => {
  assert.ok(LOCALES.some(({ code, nativeName }) => code === "it" && nativeName === "Italiano"));
  assert.equal(preferredLocale("it-CH,it;q=0.9,de;q=0.5"), "it");
  assert.equal(localizeHref("/de/play?size=9#queue", "it"), "/it/play?size=9#queue");
  assert.equal(stripLocalePrefix("/it/profile"), "/profile");
  assert.equal(stripLocalePrefix("/items"), "/items");
  assert.ok(isRouteActive("/it/learn/openings", "/learn"));
  assert.equal(new URL(pageMetadata("it", "play", "/play").alternates!.canonical!.toString()).pathname, "/it/play");
  assert.equal(rootMetadata("it").openGraph?.locale, "it_IT");
});
