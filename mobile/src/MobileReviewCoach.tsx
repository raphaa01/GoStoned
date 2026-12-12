import { useEffect, useMemo, useRef, useState } from "react";
import { useI18n } from "@/components/i18n/I18nProvider";
import type { ReviewCoachProps } from "@/components/review/AnalysisReview";
import { getMobileReviewCopy } from "@/lib/i18n/reviewExperience";
import type { Locale } from "@/lib/i18n/config";
import { reviewCoachEvidence, type CoachEvidence } from "@/lib/learn/coachEvidence";
import { createCoachClient } from "@/lib/mobile/coachClient";

type CoachModel = "neural" | "rules";
const MODEL_PREFERENCE = "gostone-review-coach-model";

function savedModel(german: boolean): CoachModel {
  const saved = localStorage.getItem(MODEL_PREFERENCE);
  return saved === "rules" || saved === "neural" ? saved : german ? "neural" : "rules";
}

function coachAdvice(evidence: CoachEvidence, bestMove: string | null, locale: Locale): string {
  const german = locale === "de";
  if (locale === "it") {
    if (evidence.stable && evidence.loss >= 1 && bestMove && bestMove !== "pass") {
      const loss = new Intl.NumberFormat("it", { maximumFractionDigits: 1 }).format(evidence.loss);
      return `Considera ${bestMove} come alternativa. KataGo stima una differenza di ${loss} punti.`;
    }
    if (evidence.reasons.includes("pass")) return "Prima di passare, controlla se puoi ancora migliorare il risultato.";
    if (evidence.numbers.captured) return "Dopo una cattura, conta di nuovo le libertà dei gruppi circostanti.";
    if (evidence.reasons.includes("save")) return "Tieni d’occhio le libertà del gruppo salvato.";
    if (evidence.reasons.includes("own_threat")) return "Prepara la risposta nel caso in cui questo gruppo venga catturato alla prossima mossa.";
    if (evidence.reasons.includes("enemy_atari")) return "Leggi le vie di fuga del gruppo minacciato prima di attaccare ancora.";
    if (evidence.numbers.connected > 1) return "I gruppi collegati condividono le libertà. Controlla se sono al sicuro insieme.";
    if (evidence.reasons.includes("opening_corner")) return "Confronta lo sviluppo da questo angolo in entrambe le direzioni.";
    if (evidence.stable) return "La valutazione resta simile. Confronta la mossa con il punto libero più grande.";
    return "Leggi la risposta probabile e controlla quale gruppo avrà bisogno di aiuto.";
  }
  if (evidence.stable && evidence.loss >= 1 && bestMove && bestMove !== "pass") {
    const loss = new Intl.NumberFormat(german ? "de" : "en", { maximumFractionDigits: 1 }).format(evidence.loss);
    return german ? `Prüfe ${bestMove} als Alternative. KataGo schätzt den Unterschied auf ${loss} Punkte.`
      : `Consider ${bestMove} instead. KataGo estimates a difference of ${loss} points.`;
  }
  if (evidence.reasons.includes("pass")) return german ? "Prüfe vor dem Passen, ob noch ein Zug das Ergebnis verbessert." : "Before passing, check whether you can still improve the result.";
  if (evidence.numbers.captured) return german ? "Nach einem Fang lohnt es sich, die Freiheiten der umliegenden Gruppen neu zu zählen." : "After a capture, count the surrounding groups’ liberties again.";
  if (evidence.reasons.includes("save")) return german ? "Behalte die Freiheiten der geretteten Gruppe im Blick." : "Keep an eye on the rescued group’s liberties.";
  if (evidence.reasons.includes("own_threat")) return german ? "Prüfe, wie du reagierst, wenn die Gruppe im nächsten Zug geschlagen wird." : "Plan your reply if this group is captured next.";
  if (evidence.reasons.includes("enemy_atari")) return german ? "Lies die Fluchtmöglichkeiten der bedrohten Gruppe, bevor du weiter angreifst." : "Read the threatened group’s escape routes before attacking again.";
  if (evidence.numbers.connected > 1) return german ? "Verbundene Gruppen teilen ihre Freiheiten. Prüfe, ob sie gemeinsam sicher sind." : "Connected groups share liberties. Check whether they are safe together.";
  if (evidence.reasons.includes("opening_corner")) return german ? "Vergleiche, wie die Eckstellung in beide Richtungen entwickelt werden kann." : "Compare how you could develop from this corner in either direction.";
  if (evidence.stable) return german ? "Die Bewertung bleibt ähnlich. Vergleiche den Zug mit dem größten freien Punkt auf dem Brett." : "The evaluation stays close. Compare this move with the largest open point.";
  return german ? "Lies die naheliegende Antwort und prüfe, welche Gruppe danach Unterstützung braucht."
    : "Read the likely reply and check which group would need support next.";
}

export default function MobileReviewCoach({ game, move, before, after, playing }: ReviewCoachProps) {
  const { locale } = useI18n();
  const german = locale === "de";
  const copy = getMobileReviewCopy(locale);
  const [model, setModel] = useState(() => savedModel(german));
  const client = useRef<ReturnType<typeof createCoachClient> | null>(null);
  const cache = useRef(new Map<string, string | null>());
  const [comment, setComment] = useState<{ key: string; text: string | null } | null>(null);
  const { moveNumber, color, bestMove, scoreLoss, classification, provisional } = move;
  const evidence = useMemo(() => reviewCoachEvidence(game.boardSize, game.moves,
    { moveNumber, color, bestMove, scoreLoss, classification, provisional }, before, after),
  [game.boardSize, game.moves, moveNumber, color, bestMove, scoreLoss, classification, provisional, before, after]);
  const key = `${game.id}:${game.version}:${moveNumber}:${classification}:${bestMove}:${scoreLoss}:${provisional}`;

  useEffect(() => () => client.current?.dispose(), []);
  useEffect(() => {
    if (model !== "neural" || playing) return;
    const controller = new AbortController();
    const cached = cache.current.get(key);
    if (cached !== undefined) {
      queueMicrotask(() => {
        if (!controller.signal.aborted) setComment({ key, text: cached });
      });
    } else {
      const current = client.current ??= createCoachClient();
      void current.comment(evidence, controller.signal).then(result => {
        if (controller.signal.aborted) return;
        const text = result?.text ?? null;
        cache.current.set(key, text);
        setComment({ key, text });
      }).catch(() => undefined);
    }
    return () => controller.abort();
  }, [evidence, key, model, playing]);

  const neuralText = model === "neural" && comment?.key === key ? comment.text : null;
  return <div className="mobile-review-coach">
    <label>
      <span>{copy.coachModel}</span>
      <select value={model} onChange={(event) => {
        const selected: CoachModel = event.target.value === "rules" ? "rules" : "neural";
        setModel(selected);
        localStorage.setItem(MODEL_PREFERENCE, selected);
      }}>
        <option value="neural">{copy.neuralModel}{german ? "" : locale === "it" ? " (tedesco)" : " (Deutsch)"}</option>
        <option value="rules">{copy.rulesModel}</option>
      </select>
    </label>
    <p aria-live={playing ? "off" : "polite"} lang={neuralText ? "de" : undefined}>
      {neuralText ?? coachAdvice(evidence, bestMove, locale)}
    </p>
  </div>;
}
