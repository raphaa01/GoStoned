import type { Locale } from "@/lib/i18n/config";
import type { OpeningPhase, OpeningRole } from "./openings";

const tabs: Record<Locale, readonly [string, string]> = {
  it: ["Percorso di apprendimento", "Aperture"],
  de: ["Lernpfad", "Eröffnungen"],
  en: ["Learning Path", "Openings"],
  es: ["Ruta de aprendizaje", "Aperturas"],
  fr: ["Parcours d’apprentissage", "Ouvertures"],
  ja: ["学習コース", "布石・定石"],
  ko: ["학습 과정", "포석과 정석"],
  ky: ["Окуу жолу", "Дебюттар"],
  zh: ["学习路径", "开局"],
};

export type TrainingMode = "mixed" | "weak" | "targeted" | "review";
export const trainingModes = ["mixed", "weak", "targeted", "review"] as const;

export function openingsCopy(locale: Locale) {
  if (locale === "it") return italianOpenings;
  const de = locale === "de";
  const [path, openings] = tabs[locale];
  const phases: Record<OpeningPhase, string> = de
    ? { theory: "Theorie", guided: "Geführte Praxis", independent: "Selbstständige Praxis", transfer: "Anwendung", complete: "Abschluss" }
    : { theory: "Theory", guided: "Guided practice", independent: "Independent practice", transfer: "Application", complete: "Summary" };
  const roles: Record<OpeningRole, string> = de
    ? { invader: "Angreifer", defender: "Eckbesitzer" }
    : { invader: "Invader", defender: "Corner defender" };
  const modes: Record<TrainingMode, string> = de
    ? { mixed: "Gemischt", weak: "Schwachstellen", targeted: "Gezielt", review: "Wiederholung" }
    : { mixed: "Mixed", weak: "Weak spots", targeted: "Targeted", review: "Spaced review" };
  const rolePrompt = de ? "Spiele die Fortsetzung für diese Rolle." : "Play the continuation for this role.";
  return {
    path, openings, phases, roles, modes, rolePrompt,
    lessons: de ? "Lektionen" : "Lessons",
    course: de ? "Kurs" : "Course",
    allLessons: de ? "Alle Lektionen" : "All lessons",
    allVariants: de ? "Alle Varianten" : "All variations",
    bothRoles: de ? "Beide Rollen" : "Both roles",
    unlocked: de ? "Freigeschaltet" : "Unlocked",
    finished: de ? "Abgeschlossen" : "Complete",
    locked: de ? "Vorherige Lektion abschließen" : "Complete the previous lesson first",
    start: de ? "Kurs beginnen" : "Start course",
    resume: de ? "Kurs fortsetzen" : "Continue course",
    revisit: de ? "Lektionen ansehen" : "Review lessons",
    back: de ? "Zu den Eröffnungen" : "Back to openings",
    backToCourse: de ? "Zur Kursübersicht" : "Back to course",
    previous: de ? "Vorheriger Schritt" : "Previous step",
    next: de ? "Nächster Schritt" : "Next step",
    continue: de ? "Weiter" : "Continue",
    beginPractice: de ? "Praxis starten" : "Start practice",
    finish: de ? "Lektion abschließen" : "Finish lesson",
    nextLesson: de ? "Nächste Lektion" : "Next lesson",
    repeat: de ? "Lektion wiederholen" : "Repeat lesson",
    training: de ? "Joseki-Training" : "Joseki training",
    startTraining: de ? "Training starten" : "Start training",
    anotherRound: de ? "Weitere Runde" : "Next round",
    trainingDone: de ? "Runde abgeschlossen" : "Round complete",
    chooseMode: de ? "Trainingsmodus" : "Training mode",
    variant: de ? "Variante" : "Variation",
    chooseRole: de ? "Rolle" : "Role",
    mastery: de ? "Beherrschung" : "Mastery",
    hint: de ? "Hinweis" : "Hint",
    hintLevel: (level: number) => de ? `Hinweis ${level} von 4` : `Hint ${level} of 4`,
    shown: de ? "Der markierte Schnittpunkt zeigt die Fortsetzung der Übung." : "The marked intersection shows the exercise continuation.",
    solved: de ? "Diese Stellung ist abgeschlossen." : "This position is complete.",
    reply: de ? "Der Trainer antwortet …" : "The trainer is replying…",
    unknown: de ? "Diese Fortsetzung ist hier nicht abgedeckt. Versuche es mit dem Ziel der Übung im Blick." : "This continuation is outside the exercise. Try again with the exercise goal in mind.",
    other: de ? "Diese Fortsetzung führt in eine andere Variante. Spiele für diese Übung die vorgesehene Zugfolge." : "This continuation leads to a different variation. Play the line this exercise is practicing.",
    alternative: de ? "Der Zug eröffnet eine spielbare Alternative. In dieser Übung geht es um die zuvor gezeigte Variante." : "This move starts a playable alternative. This exercise practices the line just shown.",
    situational: de ? "Der Zug kommt in passenden Gesamtstellungen infrage. Setze hier die gezeigte Variante fort." : "This move can fit some whole-board positions. Continue the line shown here.",
    illegal: de ? "Hier ist der Zug nach den Go-Regeln nicht möglich." : "The rules of Go do not allow that move here.",
    color: (color: "black" | "white") => de ? color === "black" ? "Schwarz" : "Weiß" : color === "black" ? "Black" : "White",
    count: (done: number, total: number) => de ? `${done} von ${total} Lektionen` : `${done} of ${total} lessons`,
    due: (count: number) => de ? `${count} zur Wiederholung fällig` : `${count} due for review`,
    noDue: de ? "Zurzeit ist keine Wiederholung fällig." : "No reviews are due right now.",
    noMatch: de ? "Für diese Auswahl gibt es noch keine freigeschaltete Variante." : "No unlocked variation matches these filters yet.",
    result: (errors: number, helps: number) => de ? `Fehlversuche ${errors} · Hinweise ${helps}` : `Retries ${errors} · Hints ${helps}`,
    recentlyUnlocked: de ? "Neue Trainingsvarianten" : "New training variations",
    reviewFocus: de ? "Schwerpunkt für die Wiederholung" : "Review focus",
    sources: de ? "Fachliche Quellen" : "Go references",
  };
}

const italianOpenings = {
  path: "Percorso di apprendimento",
  openings: "Aperture",
  phases: {
    theory: "Teoria",
    guided: "Pratica guidata",
    independent: "Pratica autonoma",
    transfer: "Applicazione",
    complete: "Riepilogo"
  } satisfies Record<OpeningPhase, string>,
  roles: {
    invader: "Invasore",
    defender: "Difensore dell’angolo"
  } satisfies Record<OpeningRole, string>,
  modes: {
    mixed: "Misto",
    weak: "Punti deboli",
    targeted: "Mirato",
    review: "Ripasso dilazionato"
  } satisfies Record<TrainingMode, string>,
  rolePrompt: "Gioca la continuazione per questo ruolo.",
  lessons: "Lezioni",
  course: "Corso",
  allLessons: "Tutte le lezioni",
  allVariants: "Tutte le varianti",
  bothRoles: "Entrambi i ruoli",
  unlocked: "Sbloccato",
  finished: "Completato",
  locked: "Completa prima la lezione precedente",
  start: "Inizia corso",
  resume: "Continua corso",
  revisit: "Rivedi lezioni",
  back: "Torna alle aperture",
  backToCourse: "Torna al corso",
  previous: "Passo precedente",
  next: "Passo successivo",
  continue: "Continua",
  beginPractice: "Inizia la pratica",
  finish: "Completa lezione",
  nextLesson: "Prossima lezione",
  repeat: "Ripeti lezione",
  training: "Allenamento joseki",
  startTraining: "Inizia allenamento",
  anotherRound: "Prossimo round",
  trainingDone: "Round completato",
  chooseMode: "Modalità di allenamento",
  variant: "Variante",
  chooseRole: "Ruolo",
  mastery: "Padronanza",
  hint: "Suggerimento",
  hintLevel: (level: number) => `Suggerimento ${level} di 4`,
  shown: "L’intersezione segnata mostra la continuazione dell’esercizio.",
  solved: "Questa posizione è completata.",
  reply: "Il trainer sta rispondendo…",
  unknown: "Questa continuazione non è inclusa nell’esercizio. Riprova tenendo presente l’obiettivo.",
  other: "Questa continuazione porta a una variante diversa. Gioca la sequenza prevista dall’esercizio.",
  alternative: "Questa mossa avvia un’alternativa giocabile. L’esercizio riguarda la variante appena mostrata.",
  situational: "Questa mossa può funzionare in alcune posizioni globali. Qui continua la variante mostrata.",
  illegal: "Le regole del Go non consentono questa mossa qui.",
  color: (color: "black" | "white") => color === "black" ? "Nero" : "Bianco",
  count: (done: number, total: number) => `${done} di ${total} lezioni`,
  due: (count: number) => `${count} da ripassare`,
  noDue: "Nessun ripasso previsto al momento.",
  noMatch: "Nessuna variante sbloccata corrisponde ancora a questi filtri.",
  result: (errors: number, helps: number) => `Tentativi ${errors} · Suggerimenti ${helps}`,
  recentlyUnlocked: "Nuove varianti di allenamento",
  reviewFocus: "Obiettivo del ripasso",
  sources: "Fonti sul Go",
};
