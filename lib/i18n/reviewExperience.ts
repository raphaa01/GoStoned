import type { Locale } from "./config";

const en = {
  title: "Game review", back: "Back", nextKeyMove: "Next key move", first: "First move", last: "Last move",
  nextMovesPending: "Analyzing more moves…", pauseReplay: "Pause replay", coach: "Coach", gameComment: "Move comment",
  done: "Done", summary: "Game summary", accuracy: "Accuracy", winner: "Winner", returnToAnalysis: "Back to analysis",
  initial: "Starting position", reviewed: "{done} of {total} moves",
  partial: "Preliminary · {done} of {total} moves", preliminary: "Preliminary",
  accuracyHelp: "GoStone accuracy: average of 100 × exp(−max(point loss / 6, win-probability loss × 4)) over evaluated moves. This is a GoStone estimate, not a Chess.com rating.",
  capturedOne: "{move} captures one stone.", captured: "{move} captures {count} stones.", connected: "{move} connects separate groups.",
  atari: "After {move}, this group has only one liberty and is in atari.",
  saves: "{move} gives the group more liberties and gets it out of atari.",
};

const de: typeof en = {
  title: "Partie-Analyse", back: "Zurück", nextKeyMove: "Nächster Schlüsselzug", first: "Zum Anfang", last: "Zum Ende",
  nextMovesPending: "Weitere Züge werden analysiert…", pauseReplay: "Wiedergabe pausieren", coach: "Coach", gameComment: "Zugkommentar",
  done: "Fertig", summary: "Partieübersicht", accuracy: "Genauigkeit", winner: "Gewonnen", returnToAnalysis: "Zur Analyse",
  initial: "Startposition", reviewed: "{done} von {total} Zügen",
  partial: "Vorläufig · {done} von {total} Zügen", preliminary: "Vorläufig",
  accuracyHelp: "GoStone-Genauigkeit: Mittelwert aus 100 × exp(−max(Punktverlust / 6, Gewinnwahrscheinlichkeitsverlust × 4)) über bewertete Züge. Eine GoStone-Schätzung, keine Chess.com-Wertung.",
  capturedOne: "{move} schlägt einen Stein.", captured: "{move} schlägt {count} Steine.", connected: "{move} verbindet getrennte Gruppen.",
  atari: "Nach {move} hat diese Gruppe nur eine Freiheit und steht im Atari.",
  saves: "{move} gibt der Gruppe mehr Freiheiten und löst das Atari auf.",
};

export function getReviewExperienceCopy(locale: Locale): typeof en {
  if (locale === "it") return {
    title: "Analisi della partita",
    back: "Indietro",
    nextKeyMove: "Prossima mossa chiave",
    first: "Prima mossa",
    last: "Ultima mossa",
    nextMovesPending: "Analisi di altre mosse…",
    pauseReplay: "Metti in pausa",
    coach: "Coach",
    gameComment: "Commento alla mossa",
    done: "Fatto",
    summary: "Riepilogo della partita",
    accuracy: "Precisione",
    winner: "Vincitore",
    returnToAnalysis: "Torna all’analisi",
    initial: "Posizione iniziale",
    reviewed: "{done} di {total} mosse",
    partial: "Provvisoria · {done} di {total} mosse",
    preliminary: "Provvisoria",
    accuracyHelp: "Precisione GoStone: media di 100 × exp(−max(perdita di punti / 6, perdita di probabilità di vittoria × 4)) sulle mosse valutate. È una stima GoStone, non una valutazione Chess.com.",
    capturedOne: "{move} cattura una pietra.",
    captured: "{move} cattura {count} pietre.",
    connected: "{move} collega gruppi separati.",
    atari: "Dopo {move}, questo gruppo ha una sola libertà ed è in atari.",
    saves: "{move} dà più libertà al gruppo e lo libera dall’atari.",
  };
  return locale === "de" ? de : en;
}

export function getMobileReviewCopy(locale: Locale) {
  if (locale === "it") return {
    finalPosition: "Posizione finale",
    strength: "Profondità dell’analisi",
    start: "Avvia analisi",
    quick: "Rapida",
    standard: "Standard",
    high: "Alta",
    quickHint: "Analisi rapida delle mosse chiave.",
    standardHint: "Valutazione più precisa delle mosse chiave.",
    highHint: "Ricerca più profonda delle mosse chiave. Può richiedere più tempo.",
    coachModel: "Modello del coach",
    rulesModel: "Basato su regole",
    neuralModel: "GoStone Coach v5",
  };
  return locale === "de" ? {
    finalPosition: "Endstellung", strength: "Analysestärke", start: "Analyse starten",
    quick: "Schnell", standard: "Standard", high: "Hoch",
    quickHint: "Kurze Analyse der Schlüsselzüge.", standardHint: "Genauere Bewertung der Schlüsselzüge.",
    highHint: "Tiefere Suche für Schlüsselzüge. Kann etwas länger dauern.",
    coachModel: "Coach-Modell", rulesModel: "Regelbasiert", neuralModel: "GoStone Coach v5",
  } : {
    finalPosition: "Final position", strength: "Analysis strength", start: "Start analysis",
    quick: "Quick", standard: "Standard", high: "High",
    quickHint: "Quick analysis of key moves.", standardHint: "More precise evaluation of key moves.",
    highHint: "Deeper search for key moves. This may take a little longer.",
    coachModel: "Coach model", rulesModel: "Rule-based", neuralModel: "GoStone Coach v5",
  };
}
