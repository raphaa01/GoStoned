import type { LocalizedLine } from "./curriculum";
import type { BoardMarks, OpeningCourse, OpeningDrill, OpeningStep, OpeningTransfer, TheoryFrame } from "./openings";

const t = (de: string, en: string): LocalizedLine => ({ de, en });

function move(
  at: string, comment: LocalizedLine, hints: OpeningStep["hints"], marks?: BoardMarks, rating?: OpeningStep["rating"],
): OpeningStep {
  return { at, comment, hints, marks, rating };
}

const invasion = move("C17",
  t("Der 3-3-Punkt liegt unter dem Hoshi. Von hier aus kann der Angreifer mit beiden Bretträndern Augenraum schaffen.",
    "The 3–3 lies under the star point. From here the invader can use both board edges to make eye space."),
  [
    t("Suche Augenraum in der Ecke.", "Look for eye space in the corner."),
    t("Spiele auf der Eckseite des Hoshi.", "Play on the corner side of the star point."),
    t("Zähle von beiden Rändern drei Linien.", "Count three lines from both edges."),
  ]);
const block = move("C16",
  t("Der Block verbindet sich mit dem Hoshi. Er beschränkt die Ausdehnung an einer Seite und lässt dem Angreifer die andere.",
    "The block connects to the star point. It restricts expansion along one side and leaves the invader the other."),
  [
    t("Begrenze die Eckgruppe auf einer Seite.", "Contain the corner group from one side."),
    t("Setze direkt neben den Hoshi.", "Play directly next to the star point."),
    t("Blockiere auf der Seite, die im Beispiel die Hauptreihe der Außensteine beginnt.", "Play the block that starts the outside row shown in this example."),
  ], { arrows: [["C16", "C13"]] });
const grow = move("D17",
  t("Die Verlängerung verbindet sich direkt mit dem ersten Stein und vergrößert den verfügbaren Augenraum entlang des Rands.",
    "The extension connects directly to the first stone and increases the space for eyes along the edge."),
  [
    t("Gib dem ersten Stein eine Basis.", "Give the first stone a base."),
    t("Verlängere entlang der offenen Seite.", "Extend along the open side."),
    t("Bleib auf derselben Linie und nimm die nächste Freiheit in Richtung der offenen Seite.", "Stay on the same line and occupy the next liberty toward the open side."),
  ]);
const start = [invasion, block, grow];
const extend = move("E16",
  t("Die gerade Verlängerung hält die Außensteine verbunden. Sie lässt dem Angreifer Raum auf der zweiten Linie und spart dem Verteidiger einen Nahkampf.",
    "The straight extension keeps the outside stones connected. It leaves the invader space on the second line and saves the defender a close fight."),
  [
    t("Baue die Außenseite mit einer verbundenen Form auf.", "Build the outside with a connected shape."),
    t("Setze die Reihe der beiden Außensteine fort.", "Continue the row of two outside stones."),
    t("Bleib auf der vierten Linie und verlängere über den Hoshi hinaus.", "Stay on the fourth line and extend past the star point."),
  ]);
const knight = move("F18",
  t("Der kleine Springerschritt gewinnt Raum auf der zweiten Linie. Die Eckgruppe hat Platz zum Leben. Der Abstand lässt später Randzüge zu.",
    "The small knight's move gains space on the second line. The corner group has room to live. The gap leaves later plays along the edge."),
  [
    t("Nimm Platz für die Eckgruppe.", "Take space for the corner group."),
    t("Wechsle auf die zweite Linie.", "Move to the second line."),
    t("Spiele einen kleinen Springerschritt vom letzten eigenen Stein weg von der Ecke.", "Make a small knight's move from your last stone, away from the corner."),
  ], { territory: ["A18", "A19", "B18", "B19", "C18", "C19"], group: ["C16", "D16", "E16"], arrows: [["D15", "D11"]] });
const hane = move("E17",
  t("Das Hane biegt um den Kopf der zwei Invasionssteine. Es greift ihre Freiheiten an, lässt aber den biegenden Stein diagonal neben dem Hoshi stehen.",
    "The hane bends around the head of the two invading stones. It attacks their liberties, but the bending stone stands diagonally from the star point."),
  [
    t("Übe direkten Druck auf den Kopf der Gruppe aus.", "Put direct pressure on the head of the group."),
    t("Biege von außen um den letzten Invasionsstein herum.", "Bend around the last invading stone from the outside."),
    t("Setze auf der dritten Linie direkt an den Kopf der Zweierkette.", "Play on the third line directly against the head of the two-stone chain."),
  ], { emphasis: ["E16"] }, "alternative");
const under = move("E18",
  t("Der Angreifer geht unter das Hane. Der neue Stein bedroht den biegenden Stein und hält eine Ausdehnung entlang des Rands offen.",
    "The invader goes underneath the hane. The new stone threatens the bending stone and keeps an extension along the edge open."),
  [
    t("Halte den Rand offen und gib dem Hane eine Antwort.", "Keep the edge open and answer the hane."),
    t("Suche die freie Stelle direkt unter dem Hane.", "Look for the open point directly under the hane."),
    t("Berühre den biegenden Stein auf der zweiten Linie.", "Touch the bending stone from the second line."),
  ], { emphasis: ["F17", "E16"] });
const extendHane = move("F17",
  t("Die Außenpartei verlängert den Hane-Stein. Beide Steine hängen zusammen und drängen die Invasion auf die zweite Linie.",
    "The outside player extends the hane stone. The two stones are connected and press the invasion onto the second line."),
  [
    t("Verschaffe dem Hane-Stein Freiheiten.", "Give the hane stone liberties."),
    t("Verlängere entlang der dritten Linie.", "Extend along the third line."),
    t("Setze an das freie Ende des Hane-Steins in Richtung offene Seite.", "Play at the free end of the hane stone toward the open side."),
  ], undefined, "situational");
const push = move("F18",
  t("Der Angreifer drückt auf der zweiten Linie weiter. Das gibt dem Randstein eine direkte Verbindung und lässt den zweiten Eckrand für später offen.",
    "The invader pushes along the second line. This directly connects the edge stone and leaves the other edge of the corner open for later."),
  [
    t("Verbinde den Randstein und gewinne Platz.", "Connect the edge stone and gain room."),
    t("Bleib unter der gegnerischen Reihe.", "Stay underneath the opposing row."),
    t("Verlängere einmal auf der zweiten Linie zur offenen Seite.", "Extend once on the second line toward the open side."),
  ]);
const outside = move("G17",
  t("Die Außenreihe wird länger. Die Invasion hat Raum am Rand und noch Optionen an beiden Enden. In der Eröffnung kann jetzt ein großer Zug anderswo mehr bringen.",
    "The outside row grows longer. The invasion has room along the edge and options at both ends. In the opening a large move elsewhere can now be worth more."),
  [
    t("Bewahre die zusammenhängende Außenform.", "Preserve the connected outside shape."),
    t("Bleib auf der dritten Linie.", "Stay on the third line."),
    t("Verlängere die Außenreihe gerade um einen Punkt.", "Extend the outside row straight by one point."),
  ]);
const reach = move("F17",
  t("Der Verteidiger greift mit einem Ein-Punkt-Sprung weiter aus. Der Zwischenraum gibt dem Angreifer einen konkreten Ansatzpunkt.",
    "The defender reaches further with a one-space jump. The gap gives the invader a concrete point to probe."),
  [
    t("Greife weiter über die offene Seite aus.", "Reach further along the open side."),
    t("Setze auf der Linie der beiden Invasionssteine an.", "Look on the line of the two invading stones."),
    t("Lass zwischen der Invasionskette und deinem Stein einen freien Punkt.", "Leave one empty point between the invading chain and your stone."),
  ], { emphasis: ["E17"] }, "alternative");
const probe = move("E17",
  t("Der Angreifer verbindet die eigene Kette und berührt zugleich den vorgelagerten Stein. Der nächste Gegenzug entscheidet, wie die Außenform zusammenhält.",
    "The invader extends the connected chain while contacting the advanced stone. The next reply determines how the outside shape holds together."),
  [
    t("Nutze die Lücke, solange sie offen ist.", "Use the gap while it is open."),
    t("Setze direkt an der eigenen Zweierkette an.", "Play directly against your two-stone chain."),
    t("Fülle den freien Punkt zwischen der Kette und dem vorgelagerten Stein.", "Fill the open point between the chain and the advanced stone."),
  ]);
const bridge = move("E16",
  t("Die Verlängerung vom Hoshi gibt dem Außenstein diagonale Unterstützung. Die Außenpartei behält Druck, doch die beiden Außensteine bleiben schneidbar.",
    "The extension from the star point gives the outside stone diagonal support. The outside side keeps pressure, though the two outer stones can still be cut apart."),
  [
    t("Unterstütze den vorgelagerten Stein aus deiner starken Form.", "Support the advanced stone from your strong shape."),
    t("Spiele auf der Linie des Hoshi.", "Play on the star point's line."),
    t("Verlängere vom Hoshi direkt über den gerade gespielten gegnerischen Stein.", "Extend from the star point directly over the last opposing move."),
  ], { emphasis: ["F16"] });
const settle = move("F18",
  t("Der Angreifer biegt zur zweiten Linie ab. Die Steine können entlang des Rands Augenraum gewinnen. Der diagonale Übergang lässt beiden Seiten spätere Züge.",
    "The invader bends to the second line. The stones can make eye space along the edge. The diagonal transition leaves later plays for both sides."),
  [
    t("Sichere Raum nahe am Rand.", "Secure space close to the edge."),
    t("Suche den zweiten Linienpunkt neben dem vorgelagerten Stein.", "Look for the second-line point adjacent to the advanced stone."),
    t("Setze schräg unter deinen letzten Stein, direkt unter den gegnerischen Stein.", "Play diagonally below your last stone, directly underneath the opposing stone."),
  ], { emphasis: ["E18", "F16"] });

const doubleHane = move("F18",
  t("Das zweite Hane greift den Randstein an und lässt eine Schnittstelle. Wer am Schnitt zieht, muss die Freiheiten der inneren Gruppe neu zählen.",
    "The second hane pressures the edge stone and leaves a cut. If you cut there, count the liberties of the inner group again."),
  [
    t("Übe Druck auf den einzelnen Randstein aus.", "Pressure the single edge stone."),
    t("Biege ein zweites Mal um den gegnerischen Stein.", "Bend a second time around the opposing stone."),
    t("Setze auf der zweiten Linie direkt neben den letzten Invasionsstein.", "Play on the second line directly beside the last invading stone."),
  ], { emphasis: ["F17"] }, "situational");
const flowerCut = move("F17",
  t("Der Schnitt setzt den ersten Hane-Stein in Atari. Der Verteidiger kann ihn direkt mit dem Hoshi verbinden.",
    "The cut puts the first hane stone in atari. The defender can connect it directly to the star point."),
  [
    t("Greife die Verbindung der beiden Hane-Steine an.", "Attack the connection between the two hane stones."),
    t("Suche den äußeren der beiden Schnittpunkte.", "Look for the outside one of the two cutting points."),
    t("Spiele direkt neben dem ersten Hane-Stein auf der dritten Linie.", "Play right next to the first hane stone on the third line."),
  ]);
const flowerJoin = move("E16",
  t("Die Verbindung rettet den ersten Hane-Stein und schließt ihn an den Hoshi an. Der tiefere Hane-Stein bleibt allein.",
    "The connection saves the first hane stone and joins it to the star point. The deeper hane stone remains isolated."),
  [
    t("Rette den Stein, der nur eine Freiheit hat.", "Save the stone down to one liberty."),
    t("Verbinde ihn mit dem Hoshi.", "Connect it to the star point."),
    t("Fülle seine einzige Freiheit auf der vierten Linie.", "Fill its sole liberty on the fourth line."),
  ]);
const flowerAtari = move("G18",
  t("Der zweite Hane-Stein steht in Atari. Prüfe trotzdem die Gegengefahr für den Randstein und die inneren Invasionssteine.",
    "The second hane stone is in atari. Still check the counter-threat to the edge stone and the inner invading stones."),
  [
    t("Nimm dem einzelnen Stein eine Freiheit.", "Take a liberty from the single stone."),
    t("Spiele auf seiner Linie von der offenen Seite her.", "Play on its line from the open side."),
    t("Setze auf der zweiten Linie direkt neben den einzelnen gegnerischen Stein.", "Play on the second line directly beside the isolated opposing stone."),
  ]);
const counterAtari = move("D18",
  t("Das Gegenatari trifft den einzelnen Randstein. Die inneren Invasionssteine und der Randstein teilen sich diesen Verbindungspunkt.",
    "The counter-atari targets the lone edge stone. The inner invading stones and the edge stone share this connection point."),
  [
    t("Suche ein Gegenatari.", "Look for a counter-atari."),
    t("Zähle die Freiheiten des einzelnen gegnerischen Randsteins.", "Count the liberties of the single opposing edge stone."),
    t("Besetze seine letzte Freiheit auf der zweiten Linie.", "Occupy its last liberty on the second line."),
  ]);

const main = [...start, extend, knight];
const doublePush = [...start, hane, under, extendHane, push, outside];
const jump = [...start, reach, probe, bridge, settle];
const straightPush = move("E17",
  t("Nach der geraden Verlängerung kann der Angreifer erst auf der dritten Linie schieben. So gewinnt er Platz, bevor er zum Rand abbiegt.",
    "After the straight extension the invader can first push along the third line. This gains space before bending toward the edge."),
  probe.hints, undefined, "alternative");
const stopPush = move("F17",
  t("Der Verteidiger legt sich vor die Invasionskette. Der Angreifer kann jetzt zur zweiten Linie abbiegen. Vergleiche diese Form mit der Sprungvariante.",
    "The defender gets in front of the invading chain. The invader can now bend to the second line. Compare this shape with the jumping line."),
  [
    t("Lenke die Kette an den Rand.", "Guide the chain toward the edge."),
    t("Bleib auf Höhe der vorrückenden Kette.", "Stay on the advancing chain's line."),
    t("Setze dich direkt vor ihren Kopf auf der dritten Linie.", "Play directly in front of its head on the third line."),
  ]);
const pushFirst = [...start, extend, straightPush, stopPush, settle];
const flower = [...start, hane, under, doubleHane, flowerCut, flowerJoin, flowerAtari, counterAtari];
const grab = move("F19",
  t("Der Fang gewinnt einen Stein. Danach kann das Gegenüber die innere Zweierkette am anderen Rand in Atari setzen. Lies ihre Flucht, bevor du den Fang wählst.",
    "The capture wins one stone. The opponent can then put the inner pair in atari at the other edge. Read its escape before choosing the capture."),
  flowerAtari.hints, undefined, "situational");
const innerAtari = move("C18",
  t("Die beiden verbundenen Steine haben nur noch eine Freiheit. Die gerade eroberte Randstelle hilft ihnen hier wenig.",
    "The connected pair now has one liberty. The point just captured along the edge does little to help them here."),
  counterAtari.hints, { liberties: ["B17"], group: ["C17", "D17"] });
const ignoreAtari = move("R3",
  t("Der Zug anderswo lässt die innere Kette im Atari. Das Gegenüber kann beide Steine mit einem Zug schlagen.",
    "Playing elsewhere leaves the inner chain in atari. The opponent can capture both stones in one move."),
  counterAtari.hints, undefined, "mistake");
const capturePair = move("B17",
  t("Der Zug nimmt der Zweierkette ihre letzte Freiheit. Beide Steine werden vom Brett genommen.",
    "The move takes the pair's final liberty. Both stones are removed from the board."),
  counterAtari.hints);
const ignoreOutsideAtari = move("R17",
  t("Dieser Zug anderswo lässt den ersten Hane-Stein im Atari stehen. Dadurch kann die Gegenpartei den Stein schlagen und einen Verbindungspunkt der Außenstellung besetzen.",
    "Playing elsewhere leaves the first hane stone in atari. The opponent can capture it and occupy a connection point in the outside shape."),
  flowerJoin.hints, undefined, "mistake");
const captureOutside = move("E16",
  t("Der Zug nimmt dem Hane-Stein die letzte Freiheit. Die Hane-Steine können sich jetzt nicht mehr miteinander verbinden.",
    "The move takes the hane stone's last liberty. The hane stones can no longer connect to each other."),
  flowerJoin.hints);
const punishOverreach = move("G18",
  t("Die Eckpartei verlängert von ihrem Randstein aus. Das frühe Eindringen des Verteidigers hat die Eckbasis in dieser Stellung kaum verkleinert.",
    "The corner side extends from its edge stone. The defender's early contact has done little to shrink the corner base in this position."),
  push.hints);
const overreach = move("F17",
  t("Dieser Kontakt drückt gegen den Randstein. Die Eckpartei kann gerade zur offenen Seite verlängern, während zwischen Kontaktstein und Außenreihe eine Lücke bleibt.",
    "This contact presses the edge stone. The corner side can extend toward the open side while a gap remains between the contact stone and the outside row."),
  extend.hints, { emphasis: ["E17"] }, "inaccurate");
const mirroredMain = ["C17", "D17", "C16", "D15", "B14"];
const path = (steps: readonly OpeningStep[]) => steps.map(({ at }) => at);
const frames = (steps: readonly OpeningStep[], from = 0, setup?: string): TheoryFrame[] =>
  steps.slice(from).map(({ comment, marks }, index) => ({ setup, comment, marks, path: path(steps.slice(0, from + index + 1)) }));
const mainEnd = path(main);
const mainId = "straight-extension";
const pushId = "hane-push";
const jumpId = "one-space-jump";
const pressId = "push-before-bending";
const flowerId = "double-hane";
const drill = (role: OpeningDrill["role"], variants: readonly string[], settings: Partial<OpeningDrill> = {}): OpeningDrill =>
  ({ variants, role, ...settings });
const mix = [mainId, pushId, jumpId, pressId, flowerId];

const direction = (setup: "left-support" | "top-support", vary = false): OpeningTransfer => {
  const left = setup === "left-support";
  return {
    setup, path: ["C17"], vary, variant: mainId, role: "defender",
    prompt: t("Blockiere so, dass die Außenstellung mit den eigenen Steinen entlang einer Seite arbeiten kann.",
      "Block so the outside position can work with friendly stones along a side."),
    feedback: t("Vergleiche die beiden Nachbarpunkte zwischen dem Hoshi und der Invasion. Wo kann deine Außenstellung an eigene Steine anschließen?",
      "Compare the two adjacent points between the star point and the invasion. Where can your outside position work with friendly stones?"),
    answers: [{
      at: left ? "C16" : "D17", rating: "situational",
      continuation: left ? mainEnd.slice(1) : mirroredMain.slice(1),
      comment: t("Der Block schließt diese Seite für die Invasion. Die Außensteine können den Raum zu den eigenen Steinen hin mitentwickeln.",
        "The block closes this side to the invasion. The outside stones can help develop the space toward the friendly stones."),
    }],
  };
};

const tenuki: OpeningTransfer = {
  setup: "tenuki", path: mainEnd, vary: true, variant: mainId, role: "defender",
  prompt: t("Die Ecke ist vorerst ruhig. Wähle einen großen Zug in einer anderen Ecke.",
    "The corner is quiet for now. Choose a large move in another corner."),
  feedback: t("Die kurze Außenreihe hängt zusammen. Prüfe zuerst die beiden gegnerischen Hoshi auf dem übrigen Brett.",
    "The short outside row is connected. First examine the two opposing star points on the rest of the board."),
  answers: [
    { at: "R17", rating: "situational", comment: t("Die zweite Invasion beansprucht eine weitere Ecke. Du nutzt das Zugrecht, bevor der Hoshi dort Unterstützung bekommt.",
      "The second invasion claims another corner. You use your turn before that star point gains support.") },
    { at: "C3", rating: "situational", comment: t("Die zweite Invasion schafft Raum am unteren Rand. Die bereits verbundene Außenreihe in der ersten Ecke kann warten.",
      "The second invasion creates room along the lower edge. The connected outside row in the first corner can wait.") },
    { at: "F3", rating: "situational", comment: t("Der tiefe Annäherungszug begrenzt die Entwicklung des anderen Hoshi entlang der Seite. Die verbundene Außenform gibt dir Zeit für diesen großen Zug.",
      "The low approach limits development from the other star point along the side. The connected outside shape gives you time for this large move.") },
  ],
};

const references = {
  simple: { title: "Online Go Server · Joseki 331, straight extension", url: "https://online-go.com/joseki/331" },
  alphago: { title: "Lucas Baker and Fan Hui · Innovations of AlphaGo, diagrams 3–6", url: "https://deepmind.google/blog/innovations-of-alphago/" },
  flower: { title: "Online Go Server · Joseki 56057, flower variation", url: "https://online-go.com/joseki/56057" },
  teaching: { title: "19×19 for Beginners · Joseki basics, diagrams 20–23", url: "https://forums.online-go.com/t/19x19-for-beginners-series-part-4-joseki-basics/31713" },
  katago: { title: "KataGo · local analysis, v1.17.0", url: "https://github.com/lightvector/KataGo/releases/tag/v1.17.0" },
};

export const directThreeThree: OpeningCourse = {
  id: "direct-three-three",
  type: "Joseki",
  category: "4-4 · Hoshi",
  size: 19,
  title: t("Direkte 3-3-Invasion", "Direct 3–3 Invasion"),
  description: t("Lerne, unter einem Hoshi in der Ecke zu leben, in die passende Richtung zu blockieren und auf neue Antworten zu reagieren.",
    "Learn to live under a star point, choose a blocking direction, and adapt to different replies."),
  difficulty: t("Grundkenntnisse", "Go fundamentals"),
  defaultSetup: "hoshi",
  practiceSetups: ["hoshi", "tenuki"],
  setups: {
    hoshi: { black: [], white: ["D16"] },
    "left-support": { black: ["Q16", "Q4", "K16"], white: ["D16", "D4", "C9"] },
    "top-support": { black: ["D4", "Q4", "D10"], white: ["D16", "Q16", "L17"] },
    tenuki: { black: ["Q16", "D4"], white: ["D16", "Q4"] },
    "choose-corner": { black: ["Q16", "O17", "K16"], white: ["D16", "Q4", "D4", "C5"] },
  },
  variants: [
    { id: mainId, title: t("Gerade Verlängerung", "Straight extension"), classification: "standard", unlockedBy: "main-line", steps: main, source: "simple" },
    { id: pushId, title: t("Hane und Schieben", "Hane and push"), classification: "alternative", unlockedBy: "hane", steps: doublePush, source: "alphago" },
    { id: jumpId, title: t("Ein-Punkt-Sprung", "One-space jump"), classification: "alternative", unlockedBy: "jump", steps: jump, source: "katago" },
    { id: pressId, title: t("Erst schieben, dann abbiegen", "Push before bending"), classification: "alternative", unlockedBy: "jump", steps: pushFirst, source: "katago" },
    { id: flowerId, title: t("Doppel-Hane bis zum Gegenatari", "Double hane to the counter-atari"), classification: "situational", unlockedBy: "mistakes", steps: flower, source: "flower" },
    { id: "outside-contact", title: t("Verfrühter Kontakt", "Premature contact"), classification: "inaccurate",
      steps: [...main, overreach, punishOverreach], context: "tenuki", source: "katago" },
    { id: "ignored-atari", title: t("Atari in der Ecke übersehen", "Missing atari in the corner"), classification: "mistake",
      steps: [...flower, grab, innerAtari, ignoreAtari, capturePair], context: "tenuki", source: "teaching" },
    { id: "ignored-outside-atari", title: t("Atari außen übersehen", "Missing atari on the outside"), classification: "mistake",
      steps: [...flower.slice(0, 7), ignoreOutsideAtari, captureOutside], context: "tenuki", source: "flower" },
  ],
  sources: references,
  lessons: [
    {
      id: "idea", title: t("Ecke und Einfluss", "Corner and influence"),
      goal: t("Du erkennst den Invasionspunkt und kannst erklären, was beide Seiten im Tausch gewinnen.",
        "You can find the invasion point and explain what each side gains in the exchange."),
      theory: [
        { comment: t("Der Hoshi steht vier Linien von beiden Rändern entfernt. Von dort beeinflusst ein Stein beide Seiten und das Zentrum. Der Raum näher an der Ecke bleibt offen.",
          "The star point is four lines from both edges. A stone there influences both sides and the center. The space closer to the corner stays open."), marks: { group: ["D16"], arrows: [["D16", "H16"], ["D16", "D12"]] } },
        ...frames(main).slice(0, 2),
        { path: mainEnd, marks: knight.marks, comment: t("Die markierten Punkte liegen im Raum der Eckgruppe. Sicheres Gebiet entsteht, wenn lebende Steine den Raum umschließen. Die Außenreihe beeinflusst das Zentrum und kann helfen, offenes Gelände später in Gebiet zu verwandeln.",
          "The marked points lie in the corner group's space. Secure territory comes from living stones enclosing space. The outside row influences the center and can help turn open space into territory later.") },
      ],
      guided: [drill("invader", [mainId], { endAfter: 1 })],
      independent: [drill("invader", [mainId], { endAfter: 1, vary: true })],
      transfer: [{
        path: mainEnd, mark: true, vary: true, variant: mainId,
        prompt: t("Markiere einen freien Punkt im möglichen Augengebiet der Eckgruppe.", "Mark an empty point in the corner group's potential eye space."),
        answers: ["B18", "C18", "C19", "B19"].map((at) => ({ at, rating: "situational", comment: t("Hier nutzen die Ecksteine die Brettränder. Die Außensteine wirken hauptsächlich auf der anderen Seite ihrer Reihe.",
          "Here the corner stones use the board edges. The outside stones mainly influence the other side of their row.") })),
        feedback: t("Suche auf der Randseite der Invasionssteine. Dort müssen weniger Richtungen umschlossen werden.", "Look on the edge side of the invaders. Fewer directions need to be surrounded there."),
      }],
    },
    {
      id: "main-line", title: t("Die kurze Grundform", "The short main line"),
      goal: t("Du kannst die kurze Zugfolge auf beiden Seiten spielen und erkennst ihren Ruhepunkt.",
        "You can play the short sequence from both sides and recognize when it settles."),
      theory: frames(main),
      guided: [drill("invader", [mainId]), drill("defender", [mainId])],
      independent: [drill("defender", [mainId], { vary: true }), drill("invader", [mainId], { vary: true })],
      transfer: [{
        path: mainEnd, mark: true, vary: true, variant: mainId,
        prompt: t("Markiere einen leeren Punkt zwischen den diagonal getrennten Steinen an der Kante der Eckform.", "Mark an empty point between the diagonally separated parts of the corner shape."),
        answers: ["E18", "E17"].map((at) => ({ at, rating: "situational", comment: t("An dieser Kante bleibt Spielraum. In der Eröffnung vergleiche den örtlichen Gewinn mit den großen Zügen auf dem übrigen Brett.",
          "There is still scope for play at this edge. In the opening, compare the local gain with the big moves elsewhere.") })),
        feedback: t("Schau zwischen der Zweierkette und dem Springerschritt.", "Look between the two-stone chain and the knight's move."),
      }],
    },
    {
      id: "direction", title: t("Die Blockrichtung", "Choosing the block"),
      goal: t("Du vergleichst beide Blockrichtungen mit den benachbarten Gruppen.", "You can compare both blocks with the neighboring groups."),
      theory: [
        { setup: "left-support", path: ["C17"], marks: { emphasis: ["C16", "D17"], group: ["C9", "D4", "K16"] },
          comment: t("Lokal sind beide Blockrichtungen möglich. Vergleiche die Seite mit den beiden eigenen Steinen und die Seite mit dem gegnerischen Stein am Rand.",
            "Both blocks work locally. Compare the side with two friendly stones and the side with the opponent's stone near the edge.") },
        { setup: "left-support", path: mainEnd, marks: { arrows: [["C16", "C10"]], group: ["C9", "D4"] },
          comment: t("Dieser Block stützt den Raum zwischen Hoshi und den eigenen Steinen entlang der Seite. Die gegnerische Eckgruppe entwickelt sich entlang des anderen Rands.",
            "This block supports the space between the star point and the friendly stones on the side. The invading group develops along the other edge.") },
        { setup: "top-support", path: mirroredMain, marks: { arrows: [["D17", "K17"]], group: ["L17", "Q16"] },
          comment: t("Jetzt stehen die eigenen Steine an der anderen Seite. Die gespiegelte Form lässt die Außenstellung mit ihnen zusammenarbeiten.",
            "The friendly stones are now on the other side. The mirrored shape lets the outside position work with them.") },
      ],
      guided: [drill("defender", [mainId], { setup: "left-support", endAfter: 2 })],
      independent: [drill("defender", [mainId], { setup: "left-support", endAfter: 2, vary: true })],
      transfer: [direction("top-support"), direction("left-support", true)],
    },
    {
      id: "hane", title: t("Hane und Schieben", "Hane and push"),
      goal: t("Du erkennst das Hane und weißt, wie die Eckgruppe am Rand Raum gewinnt.", "You can spot the hane and make room for the corner group along the edge."),
      theory: [
        { path: path(start), marks: { emphasis: ["E16", "E17"] },
          comment: t("Der Verteidiger hat zwei häufige Möglichkeiten. Die gerade Verlängerung verbindet. Das Hane nimmt dem Angreifer unmittelbar eine Freiheit und führt zu mehr Kontaktspiel.",
            "The defender has two common options. The straight extension connects. The hane takes a liberty immediately and leads to closer fighting.") },
        ...frames(doublePush, 3),
      ],
      guided: [drill("invader", [pushId]), drill("defender", [pushId])],
      independent: [drill("invader", [mainId, pushId], { vary: true, mixed: true }), drill("defender", [pushId], { vary: true })],
      transfer: [{
        path: path(doublePush), mark: true, vary: true, variant: pushId,
        prompt: t("Markiere den leeren Punkt, der die beiden Invasionssteine auf der zweiten Linie direkt mit der Eckkette verbindet.",
          "Mark the empty point that directly joins the second-line pair to the corner chain."),
        answers: [{ at: "D18", rating: "situational", comment: t("Die Verbindung ist verfügbar. Je nach Gesamtstellung kann es reichen, die Möglichkeit für später zu bewahren.",
          "The connection is available. Depending on the whole board, keeping the option for later may be enough.") }],
        feedback: t("Die beiden Teilgruppen des Angreifers teilen sich eine Freiheit. Suche an der Innenseite der Eckform.",
          "The two parts of the invading group share a liberty. Look on the inner side of the corner shape."),
      }],
    },
    {
      id: "jump", title: t("Den Ein-Punkt-Sprung lesen", "Reading the one-space jump"),
      goal: t("Du nutzt den Zwischenraum und erkennst den Unterschied zur geraden Verlängerung.",
        "You can use the gap and explain how the result differs from a straight extension."),
      theory: [
        { path: mainEnd, comment: t("Die kurze Grundform hält alle drei Außensteine direkt verbunden. Vergleiche sie mit der nächsten Zugfolge.",
          "The short main line keeps all three outside stones directly connected. Compare it with the next sequence.") },
        { path: path(start), comment: t("Von derselben Stellung kann der Verteidiger weiter auf der Seite ausgreifen. Achte auf den Zwischenraum.",
          "From the same position, the defender can reach further along the side. Watch the gap.") },
        ...frames(jump, 3),
        { path: path([...start, extend]), comment: t("Die gerade Verlängerung kann zur selben Form führen. Spiele die nächsten drei Züge und vergleiche das Ergebnis.",
          "The straight extension can lead to the same shape. Step through the next three moves and compare the result.") },
        ...frames(pushFirst, 4),
      ],
      guided: [drill("invader", [jumpId]), drill("defender", [jumpId]), drill("invader", [pressId], { prefix: path([...start, extend]) })],
      independent: [drill("invader", [mainId, pushId, jumpId, pressId], { vary: true, mixed: true }), drill("defender", [jumpId], { vary: true })],
      transfer: [{
        path: path(jump), mark: true, vary: true, variant: jumpId, role: "defender",
        prompt: t("Markiere den freien Schnittpunkt auf der vierten Linie der Außenstellung.", "Mark the open cutting point on the fourth line of the outside shape."),
        answers: [{ at: "F16", rating: "situational", comment: t("Hier kann der Angreifer die diagonalen Außensteine trennen. Ob ein Schnitt funktioniert, hängt von ihren Freiheiten und der Unterstützung auf der Seite ab.",
          "Here the invader can separate the diagonal outside stones. Whether a cut works depends on liberties and support along the side.") }],
        feedback: t("Suche die freie Stelle, die beide diagonal stehenden Außensteine berührt.", "Find the open point that touches both diagonal outside stones."),
      }],
    },
    {
      id: "mistakes", title: t("Freiheiten vor dem Fang", "Count liberties before capturing"),
      goal: t("Du erkennst das Gegenatari im Doppel-Hane und übst, einen verfrühten Randkontakt auszunutzen.",
        "You can spot the double-hane counter-atari and answer premature contact along the edge."),
      theory: [
        { path: path(flower.slice(0, 5)), comment: t("Diesmal biegt der Verteidiger ein zweites Mal. Der folgende Kampf zeigt, warum ein einzelner Fang das Zählen der Freiheiten nicht ersetzt.",
          "This time the defender bends a second time. The following fight shows why taking one stone cannot replace counting liberties.") },
        ...frames(flower, 5),
        ...frames([...flower, grab, innerAtari, ignoreAtari, capturePair], flower.length, "tenuki"),
        { setup: "tenuki", path: path(flower.slice(0, 7)), comment: t("Am Schnitt steht auch der erste Hane-Stein in Atari. Jetzt prüfen wir, was passiert, wenn die Außenpartei die Antwort auslässt.",
          "After the cut, the first hane stone is in atari too. See what happens if the outside player skips the reply.") },
        ...frames([...flower.slice(0, 7), ignoreOutsideAtari, captureOutside], 7, "tenuki"),
        { setup: "tenuki", path: mainEnd, comment: t("Vergleiche mit der ruhigen Hauptvariante. Ein früher Kontakt auf der offenen Seite kann den gegnerischen Randstein zu einer nützlichen Verlängerung einladen.",
          "Compare the quiet main line. Early contact on the open side can invite the opposing edge stone to make a useful extension.") },
        ...frames([...main, overreach, punishOverreach], main.length, "tenuki"),
      ],
      guided: [drill("defender", [flowerId], { prefix: path(flower.slice(0, 5)) })],
      independent: [drill("defender", [flowerId], { setup: "tenuki", prefix: path(flower.slice(0, 5)), vary: true })],
      transfer: [
        {
          setup: "tenuki", path: path([...flower.slice(0, 7), ignoreOutsideAtari]), vary: true, variant: flowerId, role: "invader",
          prompt: t("Der Eckbesitzer hat den Schnitt unbeantwortet gelassen. Schlage den Hane-Stein.",
            "The corner defender left the cut unanswered. Capture the hane stone."),
          answers: [{ at: captureOutside.at, rating: "standard", comment: captureOutside.comment }],
          feedback: t("Der erste Hane-Stein steht allein. Finde seine letzte Freiheit in Richtung Hoshi.",
            "The first hane stone stands alone. Find its final liberty toward the star point."),
        },
        {
          setup: "tenuki", path: path([...flower, grab, innerAtari, ignoreAtari]), vary: true, variant: flowerId, role: "defender",
          prompt: t("Der Gegner hat das Atari ignoriert. Nimm beide Steine vom Brett.", "The opponent ignored the atari. Capture both stones."),
          answers: [{ at: capturePair.at, rating: "standard", comment: capturePair.comment }],
          feedback: t("Zähle die Freiheiten der verbundenen inneren Steine. Welche ist als einzige übrig?", "Count the liberties of the connected inner stones. Which one remains?"),
        },
        {
          setup: "tenuki", path: path([...main, overreach]), vary: true, variant: mainId, role: "invader",
          prompt: t("Der Verteidiger hat früh Kontakt gespielt. Verlängere deinen Randstein entlang der offenen Seite.",
            "The defender made contact early. Extend your edge stone toward the open side."),
          answers: [{ at: punishOverreach.at, rating: "situational", comment: punishOverreach.comment }],
          feedback: t("Du kannst am Rand direkt verbinden und den freien Raum nutzen.", "You can connect directly along the edge and use the open space."),
        },
      ],
    },
    {
      id: "whole-board", title: t("Der nächste große Zug", "The next big move"),
      goal: t("Du wählst eine Ecke im Brettzusammenhang und erkennst, wann lokales Weiterspielen warten kann.",
        "You can choose a corner in context and recognize when further local play can wait."),
      theory: [
        { setup: "choose-corner", marks: { group: ["D16", "D4", "Q4", "C5"] },
          comment: t("Vergleiche den freien Hoshi mit der Ecke, in der der Gegner schon zwei Steine hat. Unter der freien Stellung erwartest du die vertraute Invasion. Unterstützung verändert den Kampf.",
            "Compare the bare star point with the corner where the opponent already has two stones. Under the bare stone you can expect the familiar invasion. Extra support changes the fight.") },
        { setup: "tenuki", path: mainEnd, marks: { arrows: [["Q16", "R17"], ["D4", "C3"]] },
          comment: t("Nach der kurzen Grundform ist die Außenreihe verbunden. An zwei anderen Hoshi sind die 3-3-Punkte frei. Vergleiche den Eröffnungswert mit dem Nachsetzen an der ersten Ecke.",
            "After the short main line the outside row is connected. Two other star points still have open 3–3 points. Compare their opening value with a follow-up in the first corner.") },
      ],
      guided: [drill("defender", [mainId], { setup: "tenuki" })],
      independent: [drill("invader", [mainId, pushId, jumpId, pressId], { setup: "tenuki", vary: true, mixed: true })],
      transfer: [
        {
          setup: "choose-corner", vary: true, role: "invader", variant: mainId,
          prompt: t("Finde eine Ecke, in der der Gegner nur einen Hoshi hat und die Umgebung Platz für die kurze Variante lässt.",
            "Find a corner where the opponent has only a star point and the surroundings leave room for the short line."),
          answers: [{ at: "C17", rating: "situational", continuation: mainEnd, comment: t("Dieser Hoshi hat keine direkte Unterstützung. Die Vorlage zeigt, wie eine lokale Antwort zu einer raschen Aufteilung führen kann.",
            "The isolated star point has no direct support. This example shows how a local reply can lead to a quick trade.") },
          { at: "R3", rating: "situational", comment: t("Auch unter diesem einzelnen Hoshi hast du Platz. Der eigene Stein in der Nachbarecke kann bei der späteren Entwicklung helfen.",
            "There is room under this lone star point too. The friendly stone in the neighboring corner may help later development.") }],
          feedback: t("Konzentriere dich auf eine ungestützte gegnerische Ecke. Prüfe vor der Invasion, ob schon ein zweiter Stein in der Nähe steht.",
            "Look for an unsupported opposing corner. Before invading, check whether another stone is already nearby."),
        },
        tenuki,
      ],
    },
    {
      id: "final", title: t("Gemischter Abschluss", "Mixed final practice"),
      goal: t("Du erkennst die Form in neuen Ecken und spielst beide Rollen mit wechselnden Antworten.",
        "You can recognize the shape in new corners and play both roles against changing replies."),
      theory: [
        { setup: "left-support", path: ["C17"], comment: t("Beginne mit der Gesamtstellung. Beim Block legst du fest, welche Seite du begrenzt. Beim Eindringen ist Raum am Rand dein erstes Ziel.",
          "Start by reading the whole board. As defender you choose which side to contain. As invader your first goal is room on the edge.") },
        { path: path(flower.slice(0, 8)), comment: t("Achte bei den Kontaktzügen auf gegnerische und eigene Freiheiten. Lies das Gegenatari, bevor du dich für einen Fang entscheidest.",
          "In contact play, count both sides' liberties. Read the counter-atari before committing to a capture.") },
      ],
      guided: [drill("defender", [mainId, pushId, jumpId], { vary: true, setup: "left-support", mixed: true })],
      independent: [
        drill("invader", mix, { vary: true, mixed: true, setup: "tenuki" }),
        drill("defender", mix, { vary: true, mixed: true, setup: "left-support" }),
        drill("invader", [jumpId], { vary: true, setup: "top-support" }),
        drill("defender", [flowerId], { vary: true, prefix: path(flower.slice(0, 5)) }),
      ],
      transfer: [direction("top-support", true), tenuki],
    },
  ],
};

export const openingCourses: readonly OpeningCourse[] = [directThreeThree];
