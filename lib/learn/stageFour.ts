import type { LearnLesson, LessonStep } from "./curriculum";
import { b, w, p, t, task, mark, info, choose, sequence, eyePosition, ladderSteps, DOUBLE_ATARI, NET, RACE, SNAPBACK } from "./laterLessonTools";
import { NET_PRACTICE, SNAPBACK_PRACTICE } from "./tacticalPractice";

const double = task("two-groups", 5, DOUBLE_ATARI, "black", [p(2, 2)],
  t("Die beiden weißen Gruppen haben je zwei Freiheiten. Ein Punkt grenzt an beide.", "Each white group has two liberties. One point touches both."),
  t("Beide Gruppen stehen jetzt im Atari. Das heißt Double Atari; Weiß kann nicht beide mit einem Zug retten.", "Both groups are now in atari. This is double atari; White cannot save both with one move."),
  t("Nimm eine Freiheit, die beide weißen Gruppen gemeinsam haben.", "Take a liberty shared by both white groups."));
const race = sequence("race", 5, RACE, "black", [
  { move: p(2, 0), replies: [p(0, 2)], body: t("Nimm zuerst die obere äußere Freiheit von Weiß. Weiß nimmt eine von Schwarz.", "First take White's upper outside liberty. White takes one of Black's."), success: t("Weiß hat noch zwei Freiheiten, Schwarz noch drei.", "White has two liberties left; Black has three.") },
  { move: p(2, 2), replies: [p(1, 2)], body: t("Nimm die Freiheit direkt unter dem linken weißen Stein.", "Take the liberty immediately below White's left stone."), success: t("Weiß: eine Freiheit. Schwarz: zwei. Schwarz ist noch nicht im Atari.", "White: one liberty. Black: two. Black is not in atari yet.") },
  { move: p(3, 2), body: t("Schlage die weiße Zweiergruppe, bevor sie Schwarz schlagen kann.", "Capture the white pair before it can capture Black."), success: t("Schwarz gewinnt dieses Rennen. Solche Schlagrennen heißen Semeai.", "Black wins this race. Capturing races are called semeai.") },
]);

const eye = eyePosition([p(2, 3), p(3, 3), p(4, 3)]);
const throwIn = sequence("throw-in", 7, eye, "white", [
  {
    move: p(3, 3), replies: [p(2, 3)],
    body: t("Schwarz kann im länglichen Augenraum zwei Augen bilden. Besetze als Weiß den Punkt, der den Raum teilen würde.", "Black can make two eyes in this long eye space. As White, occupy the point that would divide it."),
    success: t("Schwarz hat den linken Innenpunkt gefüllt. Der weiße Einwurf nimmt Schwarz die Möglichkeit, den Raum zu teilen.", "Black filled the left interior point. White's throw-in prevents Black from dividing the space."),
  },
  {
    move: p(4, 3),
    body: t("Die schwarze Wand hat im Inneren ihre letzte Freiheit. Schlage die Wand, bevor sie den Einwurf schlagen kann.", "The black wall has one liberty left inside. Capture the wall before it can take the throw-in."),
    success: t("Die Wand fällt. Beim Einwerfen zählt, was der Stein im gegnerischen Augenraum verändert.", "The wall falls. This throw-in works because it changes the opponent's eye space."),
  },
]);

const sharedCorner = [b(0, 0), b(1, 1), w(0, 2), w(1, 2), w(2, 0), w(2, 1), w(0, 1)];
const sacrifice = sequence("leave-one", 7, [b(0, 4), b(2, 3), b(2, 4), b(3, 5), w(0, 3), w(1, 4), w(1, 3), w(2, 2), w(3, 3), w(2, 5)], "black", [
  {
    move: p(3, 4), replies: [p(0, 5)],
    body: t("Ein schwarzer Randstein und die schwarze Zweiergruppe stehen im Atari. Hilf der größeren Gruppe, indem du sie an den Stein rechts unten anschließt.", "A black edge stone and a pair of black stones are both in atari. Save the pair by connecting it to the stone below and right."),
    success: t("Weiß nimmt den einzelnen Randstein. Schwarz hat dafür seine größere Gruppe verbunden und gerettet.", "White takes the single edge stone. Black connected and saved its larger group."),
  },
]);

const edgeChase = sequence("edge-chase", 5, [w(1, 0), w(2, 0), b(1, 1), b(2, 1), b(3, 1)], "black", [
  {
    move: p(0, 0), replies: [p(3, 0)],
    body: t("Weiß kann am oberen Rand nach links oder rechts laufen. Sperre zuerst dort ab, wo du unten noch keine Unterstützung hast.", "White can run left or right along the top edge. Block the side where you have no support underneath."),
    success: t("Weiß hat verlängert. Schwarz kontrolliert die Ausgänge darunter.", "White extended. Black controls the exits underneath."),
  },
  {
    move: p(4, 0),
    body: t("Wo endet die Flucht am Rand?", "Where does the edge escape end?"),
    success: t("Schwarz schlägt die weiße Gruppe. Durch die eigenen Steine darunter blieb der Flucht nur die erste Linie.", "Black captures the white group. The stones underneath restricted White's escape to the first line."),
  },
]);

const mixed: LessonStep[] = [
  mark("aim", 7, [w(2, 2), w(3, 3), b(2, 1), b(3, 4)], [p(3, 2), p(2, 3)],
    t("Welche leeren Punkte berühren beide weißen Gruppen? Markiere beide Kandidaten für ein Double Atari.", "Which empty points touch both white groups? Mark both candidates for a double atari."),
    t("Beide Punkte sind gemeinsam. Ein Zug dort droht erst dann mit dem Schlagen, wenn danach jede Gruppe nur noch eine Freiheit hat.", "Both points are shared. Playing on one threatens capture only if each group then has just one liberty.")),
  ...edgeChase,
];

const challenge: LessonStep[] = [
  {
    ...task("challenge-double", 7, [b(2, 1), b(3, 2), w(2, 0), w(1, 1), w(3, 0), w(4, 1), w(4, 2), w(3, 3)], "white", [p(3, 1)],
      t("Setze beide schwarzen Steine gleichzeitig ins Atari. Prüfe danach, ob der Gegner beide retten kann.", "Put both black stones in atari with one move. Then check whether the opponent can save both."),
      t("Schwarz verbindet die Steine über ihre andere gemeinsame Freiheit. Die Gruppe hat jetzt zwei Freiheiten. Prüfe bei einem Doppel-Atari immer, ob sich die Gruppen verbinden können.", "Black connects through their other shared liberty. The group now has two liberties. In a double atari, always check whether the groups can connect."),
      t("Suche eine gemeinsame Freiheit der beiden schwarzen Steine.", "Find a liberty shared by both black stones.")),
    replies: [p(2, 2)],
  },
  task("challenge-capture", 7, [b(1, 0), b(1, 1), w(0, 0), w(2, 0), w(2, 1), w(1, 2)], "black", [p(0, 1)],
    t("Die schwarze Gruppe steht im Atari. Finde den Zug, der ihr zusätzliche Freiheiten gibt.", "The black group is in atari. Find the move that gives it more liberties."),
    t("Schwarz schlägt den weißen Eckstein. Der frei gewordene Eckpunkt gibt Schwarz wieder Luft.", "Black captures the white corner stone. The newly empty corner point gives Black breathing room."),
    t("Prüfe die Freiheit, die Schwarz mit dem weißen Eckstein teilt.", "Check the liberty Black shares with the white corner stone.")),
];

const fullLadder = ladderSteps();
const compressedLadder: LessonStep[] = [
  ...fullLadder.slice(0, 3),
  {
    ...info("ladder-replay", 7, fullLadder[3].stones!, t("Die Leiter verläuft abwechselnd zur Seite und nach unten. Verfolge die weißen Freiheiten bis zum Rand.", "The ladder alternates sideways and down. Track White's liberties all the way to the edge.")),
    replay: {
      moves: fullLadder.slice(3, 9).flatMap((step) => [step.targets![0], ...(step.replies ?? [])]),
      moments: {
        0: t("Weiß hat zwei Freiheiten. Was passiert, wenn du in die falsche Richtung jagst?", "White has two liberties. What happens if you chase in the wrong direction?"),
        6: t("Obwohl die weiße Gruppe wächst, bleiben nur zwei Freiheiten.", "The white group grows but still has only two liberties."),
        12: t("Der Rand unterbricht die Treppe. Weiß bleibt eine Freiheit.", "The edge ends the staircase. White has one liberty left."),
      },
    },
  },
  { ...fullLadder[9], continuePosition: false },
];

export const STAGE_FOUR: readonly LearnLesson[] = [
  {
    id: "s4-double-atari", stage: 4, title: t("Double Atari", "Double atari"), steps: [
      double,
      {
        ...double, id: "diagonal-0-diagonal-groups", stones: [w(1, 1), w(2, 2), b(1, 0), b(1, 2), b(2, 3)], targets: [p(2, 1)],
        body: t("Die weißen Steine stehen diagonal zueinander. Welcher freie Punkt bringt trotzdem beide ins Atari?", "The white stones are diagonal to each other. Which empty point still puts both in atari?"),
      },
    ],
  },
  { id: "s4-ladder", stage: 4, title: t("Leiter", "Ladder"), steps: compressedLadder },
  {
    id: "s4-ladder-breaker", stage: 4, title: t("Eine Leiter brechen", "Ladder breaker"), steps: [
      mark("support", 7, [w(1, 1), b(0, 1), b(1, 0), b(2, 0), w(4, 2)], [p(4, 2)], t("Welche weiße Unterstützung liegt auf dem Weg der Leiter?", "Which supporting white stone lies in the ladder's path?"), t("Dieser Stein gibt Weiß beim Verbinden zusätzliche Freiheiten. Prüfe solche Steine vor dem Verfolgen.", "Connecting to this stone gives White extra liberties. Check for such stones before chasing."), "stone"),
      { ...ladderSteps(true)[2], continuePosition: false },
    ],
  },
  {
    id: "s4-net", stage: 4, title: t("Netz / Geta", "Net / geta"), steps: [
      info("net-term", 5, NET, t("Ein Netz schließt Fluchtwege mit Abstand ein. Setze die Umfassung und stoppe danach die Fluchtversuche von Weiß.", "A net encloses escape routes from a distance. Set the enclosure, then stop White's escape attempts.")),
      ...NET_PRACTICE,
      {
        ...info("other-exit", 5, NET, t("Weiß kann nach dem Netzzug auch zur anderen Seite ausweichen. Spiele die zweite Fluchtrichtung ab.", "White can also run in the other direction after the net. Play through that escape.")),
        replay: {
          moves: [p(2, 2), p(1, 2), p(0, 2), p(2, 1), p(2, 0)],
          moments: {
            2: t("Weiß läuft zuerst nach unten. Schwarz blockiert dort.", "White runs down first. Black blocks that way."),
            5: t("Auch die zweite Fluchtrichtung führt zum Schlag. Prüfe vor einem Netz beide Ausgänge.", "The other route also ends in capture. Check both exits before playing a net."),
          },
        },
      },
    ],
  },
  {
    id: "s4-snapback", stage: 4, title: t("Snapback", "Snapback"), steps: [
      info("snapback-term", 5, SNAPBACK, t("Beim Snapback opferst du einen Stein und schlägst danach eine größere Gruppe zurück. Prüfe nach dem gegnerischen Schlag ihre letzte Freiheit.", "In snapback, you sacrifice one stone and then recapture a larger group. After the opponent captures, check that group's last liberty.")),
      ...SNAPBACK_PRACTICE,
    ],
  },
  {
    id: "s4-throw-in", stage: 4, title: t("Einwerfen", "Throw-in"), steps: [
      info("purpose", 7, eye, t("Ein Einwurf besetzt einen empfindlichen Punkt innerhalb einer gegnerischen Form. Hier greifst du den Raum an, den Schwarz für zwei Augen braucht.", "A throw-in occupies a vulnerable point inside the opponent's shape. Here it targets the space Black needs to make two eyes.")),
      ...throwIn,
    ],
  },
  {
    id: "s4-shortage", stage: 4, title: t("Eine Freiheit zu wenig", "Shortage of liberties"), steps: [
      mark("count", 5, sharedCorner, [p(1, 0)], t("Die beiden schwarzen Steine sind getrennt, teilen aber ihre letzte Freiheit. Markiere sie.", "The black stones are separate but share their last liberty. Mark it."), t("Dieser eine Punkt hält beide Steine auf dem Brett.", "This single point keeps both stones on the board.")),
      {
        id: "cannot-connect", kind: "illegal", size: 5, stones: sharedCorner, toPlay: "black", targets: [p(1, 0)], expectedError: "suicide",
        body: t("Versuche, die schwarzen Steine über ihre gemeinsame Freiheit zu verbinden.", "Try to connect the black stones through their shared liberty."),
        success: t("Die verbundene Gruppe hätte keine Freiheit und würde nichts schlagen. Die Verbindung ist daher verboten.", "The connected group would have no liberties and would capture nothing, so the connection is illegal."),
      },
      info("after-capture", 5, [...sharedCorner.filter((stone) => stone.color === "white"), w(1, 0)],
        t("Weiß kann dort legal setzen, weil es damit beide schwarzen Steine schlägt. Die leeren Punkte zeigen, wo sie standen.", "White can play there legally because it captures both black stones. The empty points show where they stood.")),
    ],
  },
  { id: "s4-semeai", stage: 4, title: t("Schlagrennen / Semeai", "Capturing race / semeai"), steps: [
    mark("black-liberties", 5, RACE, [p(0, 0), p(1, 0), p(0, 2), p(1, 2)], t("Die schwarze Zweiergruppe links kämpft gegen die weiße Zweiergruppe. Markiere Schwarz' Freiheiten.", "The black pair on the left races against the white pair. Mark Black's liberties."), t("Schwarz: vier Freiheiten.", "Black: four liberties.")),
    mark("white-liberties", 5, RACE, [p(2, 0), p(2, 2), p(3, 2)], t("Markiere jetzt die Freiheiten der weißen Zweiergruppe.", "Now mark the white pair's liberties."), t("Weiß: drei Freiheiten. Schwarz beginnt und kann zuerst schlagen.", "White: three liberties. Black moves first and can capture first.")),
    ...race,
    mark("shared", 5, [b(1, 1), w(2, 2)], [p(2, 1), p(1, 2)], t("Hier sind zwei Freiheiten gemeinsam: Sie grenzen direkt an beide Farben. Markiere nur diese.", "Here two liberties are shared: they touch both colors directly. Mark only those."), t("Eine gemeinsame Freiheit gehört beiden Gruppen. Ihr Besetzen nimmt auch der eigenen Gruppe eine Freiheit.", "A shared liberty belongs to both groups. Filling it also takes a liberty from your own group.")),
  ] },

  { id: "s4-sacrifice", stage: 4, title: t("Ein Stein als Opfer", "Sacrifice"), steps: sacrifice },
  {
    id: "s4-tesuji", stage: 4, title: t("Was heißt Tesuji?", "What is a tesuji?"), steps: [
      task("rescue-and-atari", 5, [b(2, 0), w(3, 0), w(1, 1), w(2, 1), b(1, 2), b(2, 2), b(3, 1)], "black", [p(1, 0)],
        t("Der schwarze Stein am oberen Rand steht im Atari. Rette ihn und bringe gleichzeitig die weiße Zweiergruppe ins Atari.", "The black stone at the top is in atari. Save it and put the white pair in atari in the process."),
        t("Die schwarze Gruppe entkommt und Weiß hat nur noch eine Freiheit. Ein wirkungsvoller lokaler Zug wie dieser heißt Tesuji.", "The black group escapes and White has only one liberty left. An effective local move like this is called a tesuji."),
        t("Prüfe am Rand die letzte Freiheit deines Steins.", "Check your stone's last liberty on the edge.")),
      { ...choose("outside-first", t("Der freie Punkt zwischen den beiden Gruppen zählt für beide Seiten. Welche Freiheiten greifst du in diesem Schlagrennen zuerst an?", "The empty point between the groups counts for both sides. Which liberties do you attack first in this race?"),
        [t("Äußere Freiheiten des Gegners", "The opponent's outside liberties"), t("Sofort die gemeinsame Freiheit", "The shared liberty immediately")], 0,
        t("Äußere Freiheiten schwächen zuerst nur den Gegner. Die gemeinsame Freiheit kann auch deine eigene Gruppe ins Atari setzen.", "Outside liberties weaken only the opponent first. The shared liberty can also put your own group in atari."),
        t("Prüfe nach dem Zug die verbleibenden Freiheiten beider Farben.", "Check both groups' remaining liberties after the move.")), size: 5, stones: [b(1, 1), b(1, 2), w(3, 1), w(3, 2)] },
    ],
  },
  { id: "s4-mix", stage: 4, title: t("Taktik-Mix", "Tactics mix"), steps: mixed },
  { id: "s4-challenge", stage: 4, title: t("Taktik-Challenge", "Tactics challenge"), challenge: true, steps: challenge },
];
