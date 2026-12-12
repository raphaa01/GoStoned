import type { Locale } from "./config";

const COPY = {
  de: {
    tag: "DEV",
    account: "Developer-Konto",
    learningAccess: "Testzugang: Alle Lektionen sind geöffnet. Dein Fortschritt zählt weiterhin nur gelöste Lektionen.",
  },
  en: {
    tag: "DEV",
    account: "Developer account",
    learningAccess: "Test access: All lessons are open. Your progress still counts only completed lessons.",
  },
};

export function developerCopy(locale: Locale) {
  if (locale === "it") return {
    tag: "DEV",
    account: "Account sviluppatore",
    learningAccess: "Accesso di prova: tutte le lezioni sono aperte. I tuoi progressi continuano a contare solo le lezioni risolte."
  };
  return locale === "de" ? COPY.de : COPY.en;
}
