import type { LessonStep } from "./curriculum";
import { choose, info, t } from "./laterLessonTools";
import { createLearnGame, replayLearnMoves, stonesFromBoard } from "./lessonEngine";

// Full records from local GoStone bot games. The comments identify decisions
// and unsettled areas without treating a bot's play as a model solution.
const records = {
  9: "E5 G5 C5 F3 G6 H6 F6 H7 E3 E2 F4 G3 G4 H4 D2 D3 E4 F2 C2 F8 E8 E7 D8 F7 D7 E6 F5 H5 G7 G8 D5 D6 C6 D1 C1 E1 F9 H8 G9 H9 E9 C7 C8 B7 B8 B6 B5 A8 B9 -- --",
  13: "K10 D4 K4 C10 E10 L11 L10 K11 J11 J12 H12 H11 J10 G12 K12 H13 L12 M11 M12 M10 M9 L3 K3 L4 L5 M5 L6 M6 L7 K2 J2 L2 H3 D8 C11 B11 D11 B12 E8 D9 E9 D7 E7 E6 F6 F5 E5 D6 E4 F7 G6 G7 H6 G9 G10 H10 H9 G11 F10 J9 H8 L9 K9 K8 M7 H7 J7 J8 G8 F8 D5 C5 C4 F4 E3 B5 B4 A4 A3 A5 B2 K7 J6 K6 K5 M8 N6 N4 N7 N2 N5 M4 K1 L1 J1 L8 -- --",
} as const;

const moments = {
  9: {
    0: t("Schau beim Abspielen auf die Abstände auf dem kleinen Brett.", "Watch the spacing as the game plays on the small board."),
    3: t("Mit Zug 3 verteilt Schwarz seine Steine über die Mitte. Auf 9×9 erreicht der erste Stein schnell mehrere Seiten.", "Black uses move 3 to spread across the center. On 9×9 the first stone quickly reaches several sides."),
    13: t("Schwarz verbindet mit G4 seine Steine um F4 und Weiß bekommt am rechten Rand Raum.", "Black uses G4 to connect its stones near F4 while White gets room along the right edge."),
    26: t("Weiß E6 greift in der Mitte ein. Die obere und die untere Brettseite sind noch umkämpft.", "White enters at E6. Both the upper and lower sides are still contested."),
    43: t("Schwarz C8 verbindet die schwarzen Steine oben links. Weiß setzt danach an der linken Grenze an.", "Black C8 connects the upper-left stones. White now plays against the left boundary."),
    51: t("Beide haben je einmal gepasst. Schau vor der Wertung, ob alle Gruppen geklärt sind.", "Both players passed once. Before scoring, check whether every group is settled."),
  },
  13: {
    0: t("Die Aufnahme zeigt, wie auf 13×13 Kämpfe an mehreren Stellen entstehen.", "This record shows how fights start in several areas on 13×13."),
    4: t("Schwarz steht rechts, Weiß links. Die Gruppen können sich hier unabhängiger entwickeln als auf 9×9.", "Black is on the right and White on the left. Groups can develop more independently here than on 9×9."),
    16: t("Weiß H13 schlägt einen schwarzen Stein am oberen Rand. Finde den jetzt freien Punkt.", "White H13 captures a black stone on the top edge. Find the point that just became empty."),
    34: t("Weiß wechselt von der rechten unteren Ecke auf die linke Seite. Große Bretter brauchen solche Entscheidungen über die Zugrichtung.", "White switches from the lower right to the left side. Larger boards call for this kind of whole-board direction."),
    64: t("Weiß K8 schlägt fünf schwarze Steine. Prüfe, welche weißen Steine danach mehr Freiheiten haben.", "White K8 captures five black stones. Check which white stones now have more liberties."),
    98: t("Es liegen noch große offene Bereiche vor. Zwei Pässe ersetzen keine Einigung über Grenzen und Gruppenstatus.", "Large open regions remain. Two passes do not replace agreement about boundaries and group status."),
  },
} as const;

export function commentedGame(size: 9 | 13): LessonStep[] {
  const moves = records[size].split(" ").map((move) => move === "--" ? null : ({
    x: "ABCDEFGHJKLMNOPQRST".indexOf(move[0]),
    y: size - Number(move.slice(1)),
  }));
  const frames = replayLearnMoves(createLearnGame(size), moves);
  const middle = size === 9 ? 26 : 34;
  const sampleChoice = size === 9
    ? [t("Das Schwarzgebiet ist sicher", "Black's territory is secure"), t("Weiß kann in der Mitte eingreifen", "White can intervene in the center")]
    : [t("Ein zweiter Bereich wird wichtig", "A second area becomes important"), t("Nur die rechte untere Ecke zählt", "Only the lower-right matters")];
  return [
    {
      ...info("replay", size, [], t("Sieh dir die Partie an und springe zu den kommentierten Zügen. Danach beurteilst du zwei Stellungen selbst.", "Watch the game and jump to its commented moves. Then assess two positions yourself.")),
      replay: { moves, moments: moments[size] },
    },
    {
      ...choose("position-check", size === 9
        ? t("Weiß hat gerade in der Mitte gespielt. Was sagt dir die Stellung über das schwarze Gebiet?", "White just played in the center. What does the position tell you about Black's territory?")
        : t("Die Steine rechts verändern sich in diesem Zug kaum. Warum ist der Wechsel nach links trotzdem sinnvoll?", "This move barely changes the stones on the right. Why can switching to the left still make sense?"),
        sampleChoice, size === 9 ? 1 : 0,
        t("Auf dem ganzen Brett können mehrere Bereiche zugleich wichtig sein.", "Several areas can matter at the same time."),
        t("Vergleiche, welche Bereiche die Steine tatsächlich begrenzen und wo der Gegner noch Platz hat.", "Compare what the stones actually enclose with the space still open to your opponent.")),
      size, stones: stonesFromBoard(frames[middle].board), lastMove: moves[middle - 1] ?? undefined,
    },
    {
      ...choose("after-passes", t("Beide Seiten haben gepasst. Was prüfst du vor der japanischen Auszählung?", "Both sides passed. What do you check before Japanese scoring?"),
        [t("Wer mehr Steine gesetzt hat", "Who played more stones"), t("Gruppenstatus, Grenzen und Dame", "Group status, boundaries, and dame")], 1,
        t("Prüfe die Stellung und spielt bei Unklarheit weiter. Erst danach zählt ihr Gebiet, Gefangene und Komi.", "Review the position and resume if anything is unsettled. Then count territory, prisoners, and komi."),
        t("Zwei Pässe halten das Spiel erst einmal an. Gespielte Steine sind keine Gebietspunkte.", "Two passes stop play first. Placed stones are not territory points.")),
      size, stones: stonesFromBoard(frames.at(-1)!.board),
    },
  ];
}
