import type { LearnLesson } from "./curriculum";
import { b, w, p, t, task, mark, info, choose, sequence } from "./laterLessonTools";
import { corners, framework, frameworkInterior, SAFE_GROUP, settledTeachingBoard, weakStones } from "./strategicPositions";

const early = task("free-corner",19,[b(3,3),w(15,15)],"black",[p(3,15),p(2,16),p(15,3),p(16,2),p(2,15),p(15,2)],t("Zwei Ecken sind noch frei. Beanspruche eine davon, bevor du dicht neben einen eigenen Stein setzt.","Two corners remain open. Claim one before playing tightly beside an own stone."),t("Der neue Eckstein verteilt deine Stärke über das ganze Brett. 9×9 bleibt daneben ein eigener vollwertiger Modus.","The new corner stone distributes your strength across the whole board. 9×9 remains a full game mode alongside it."),t("Suche die freie Ecke oben rechts oder unten links.","Look for the open upper-right or lower-left corner."));
const context = task("toward-space",19,[b(3,2),b(3,7),w(15,3)],"black",[p(6,2),p(7,2)],t("Der schwarze Eckstein ist zum oberen Rand niedriger. Links unten steht schon Unterstützung; erweitere diesmal entlang der offenen oberen Seite.","The black corner stone is lower toward the top edge. Support already stands below on the left; extend along the open top side this time."),t("Du beanspruchst zusätzlichen freien Raum statt bereits besetzten Raum noch einmal zu sichern.","You claim additional open space instead of defending already occupied space again."),t("Links unten stehen bereits schwarze Steine. Die größere freie Seite liegt oben rechts von der Ecke.","Black stones already stand below on the left. The larger open side lies above and right of the corner."));
const settled = settledTeachingBoard(19);
const lastBoundary = settled.filter(({x,y})=>!(y===3&&(x===7||x===8)));
export const STAGE_SEVEN: readonly LearnLesson[] = [
  {id:"s7-bigger",stage:7,title:t("Das 19×19-Brett","The 19×19 board"),steps:[info("scale",19,[],t("Auf 19×19 bleiben lokale Gebiete länger offen. Die Wirkung eines Zuges auf andere Gruppen und freie Ecken wird wichtiger.","On 19×19, local territories stay open longer. A move's effect on other groups and open corners matters more.")),early]},
  {id:"s7-fuseki",stage:7,title:t("Stärke verteilen / Fuseki","Distributing strength / fuseki"),steps:[task("opening",19,[],"black",corners(19),t("Setze einen frühen Stein in eine Ecke, auf einen 3-3-, 3-4- oder 4-4-Punkt.","Place an early corner stone on a 3-3, 3-4, or 4-4 point."),t("Die ersten Züge verteilen Stärke über das Brett. Diese Eröffnungsphase heißt Fuseki; der gewählte Punkt ist nicht die einzig mögliche Eröffnung.","The first moves distribute strength over the board. This opening phase is fuseki; the chosen point is not the only possible opening."),t("Die äußerste Randlinie bietet wenig Wirkung nach außen. Wähle einen der frühen Eckpunkte weiter innen.","The very edge offers little outward reach. Choose an early corner point further inside."))]},
  {id:"s7-corners",stage:7,title:t("Freie Ecke oder dringender Zug?","Open corner or urgent move?"),steps:[
    task("urgent-over-corner",19,[...weakStones(19),w(3,15),w(15,3)],"black",[p(15,16)],
      t("Oben links lebt deine Gruppe. Anderswo ist Platz, aber rechts unten droht ein Schlag. Rette zuerst den gefährdeten Stein.", "Your upper-left group lives. There is room elsewhere, but a stone is threatened at the lower right. Save the threatened stone first."),
      t("Der Stein rechts unten erhält neue Freiheiten. Eine große Ecke kannst du später noch spielen.", "The lower-right stone gains liberties. You can play a big corner move later."),
      t("Suche die einzige Freiheit des schwarzen Steins rechts unten.", "Look for the lone liberty of the black stone at the lower right.")),
  ]},
  {id:"s7-star-point",stage:7,title:t("Der Sternpunkt und die Ecke","The star point and the corner"),steps:[
    { ...choose("star-tradeoff", t("Schwarz steht auf 4–4. Weiß nähert sich an der Seite. Was hat der einzelne Sternpunkt bereits sicher erreicht?", "Black is on 4–4. White approaches along the side. What has the lone star point already secured?"),
      [t("Eckgebiet bis zum Rand", "Corner territory to the edge"), t("Einfluss in zwei Richtungen", "Influence in two directions")], 1,
      t("Der Sternpunkt entwickelt beide Seiten. Weiß kann trotz des Sternpunkts noch auf 3–3 eindringen.", "The star point develops both sides. White can still invade at 3–3."),
      t("Prüfe, welche leeren Schnittpunkte Schwarz tatsächlich umschließt.", "Check which empty points Black actually surrounds.")), size: 19, stones: [b(3,3),w(6,2),w(15,15)] },
  ]},
  {id:"s7-komoku",stage:7,title:t("Komoku und Zugrichtung","Komoku and direction"),steps:[
    task("komoku-direction",19,[b(3,2),w(2,6),b(9,3),w(15,15)],"black",[p(6,2),p(7,2)],
      t("Der 3–4-Stein steht oben links. Weiß kommt von unten, Schwarz hat Unterstützung rechts. Entwickle dich in Richtung der Unterstützung.", "The 3–4 stone is at the upper left. White approaches from below, and Black has support to the right. Develop toward that support."),
      t("Du nutzt die unterschiedliche Wirkung des 3–4-Punkts und verbesserst die obere Seite.", "You use the asymmetric influence of 3–4 to strengthen the top side."),
      t("Die schwarze Unterstützung steht oben rechts.", "Black's support is toward the upper right.")),
  ]},
  {id:"s7-san-san",stage:7,title:t("Frühes 3–3 und spätes Eindringen","Early 3–3 and later invasion"),steps:[
    { ...choose("low-or-invasion", t("Schwarz hat die obere linke Ecke früh auf 3–3 besetzt. Weiß sitzt auf 4–4 rechts unten. Was unterscheidet einen weiteren 3–3-Zug in der weißen Ecke?", "Black occupied 3–3 at the upper left early. White has 4–4 at the lower right. What makes a further 3–3 move in White's corner different?"),
      [t("Der zweite Zug ist eine Invasion im weißen Einfluss", "The second move invades White's influence"), t("Beide Züge sind automatisch lebendig", "Both moves automatically live")], 0,
      t("Beide Züge liegen tief. Gegen einen gegnerischen Eckstein musst du zusätzlich Augenraum und Ausgänge prüfen.", "Both moves are low. Against an opposing corner stone, check eye space and exits."),
      t("Prüfe, welche Farbe in der Ziel-Ecke schon steht.", "Check which color is already in the target corner.")), size: 19, stones: [b(2,2),w(15,15)] },
  ]},
  {id:"s7-approach",stage:7,title:t("Annäherung mit Rückhalt","An approach with support"),steps:[
    ...sequence("supported-approach",19,[w(3,3),w(2,8),b(9,2),b(15,15)],"black",[
      { move:p(5,2),replies:[p(4,3)],
        body:t("Weiß kontrolliert die linke Seite. Nähere dich der oberen linken Ecke von der Seite deines schwarzen Unterstützungssteins.", "White controls the left side. Approach the upper-left corner from the side of your black supporting stone."),
        success:t("Weiß stützt seine Ecke. Schwarz kann den Annäherungsstein in Richtung des eigenen Steins entwickeln.", "White strengthens the corner. Black can develop the approach stone toward existing support.") },
    ]),
  ]},
  {id:"s7-extension",stage:7,title:t("Ecke und Seite verbinden","Developing corner and side"),steps:[
    task("side-under-pressure",19,[b(2,3),b(2,7),w(3,5),w(3,6),w(15,15)],"black",[p(2,5),p(2,6)],
      t("Weiß drückt auf die Lücke zwischen deinen Steinen. Besetze einen der beiden Punkte auf der dritten Linie direkt neben Weiß.", "White presses on the gap between your stones. Choose one of the two third-line points directly beside White."),
      t("Du verringerst die Lücke. Die Gruppen sind noch getrennt: Prüfe, wie Weiß den verbleibenden Schnitt nutzen kann.", "You narrow the gap. The groups are still separate: check how White could use the remaining cut."),
      t("Wähle neben Weiß auf der linken Seite, damit dein Stein beide schwarzen Steine unterstützt.", "Play beside White on the left side to support both black stones.")),
  ]},
  {id:"s7-joseki",stage:7,title:t("Was ist Joseki?","What is a joseki?"),steps:[
    info("local-result",19,[b(3,3),w(5,2),b(6,2),w(5,3)],t("Joseki sind bekannte lokale Zugfolgen, die beiden Seiten etwas geben. Hier hat Weiß einen Annäherungsstein nach innen erweitert, während Schwarz von seiner Ecke in Richtung der oberen Seite spielt.","Joseki are established local sequences where each side gets something. Here White has extended an approach stone inward while Black develops from the corner toward the upper side.")),
    mark("local-exchange",19,[b(3,3),w(5,2),b(6,2),w(5,3)],[p(5,2),p(5,3)],
      t("Markiere die beiden Steine, die Weiß in diesem lokalen Austausch verbunden hat.", "Mark the two stones White connected in this local exchange."),
      t("Weiß ist verbunden und Schwarz hat weiterhin den Eckstein. Ob dieser Tausch gut passt, entscheidet sich auch am übrigen Brett.", "White is connected and Black retains the corner stone. The rest of the board also determines whether the exchange fits."),"stone"),
  ]},
  {id:"s7-context",stage:7,title:t("Die Umgebung verändert den Zug","The surroundings change the move"),steps:[context,task("other-environment",19,[b(3,2),b(7,2),w(15,3)],"black",[p(2,5),p(2,6)],t("Derselbe Eckstein: Jetzt steht die Unterstützung schon oben. Erweitere entlang der freien linken Seite.","The same corner stone: support is now already above. Extend along the open left side."),t("Derselbe lokale Anfang braucht hier eine andere Richtung. Lerne die Funktion einer Sequenz, nicht nur ihre Reihenfolge.","The same local start needs a different direction here. Learn what a sequence does, not only its order."),t("Oben ist bereits schwarzer Raum beansprucht. Die offene Seite liegt links unten.","Black already claimed space above. The open side lies below on the left."))]},
  {id:"s7-direction",stage:7,title:t("Angriffsrichtung auf 19×19","Attack direction on 19×19"),steps:[
    ...sequence("whole-board-attack",19,[b(11,8),b(11,9),b(12,9),w(9,9),w(9,10),w(3,3),b(15,15)],"black",[
      { move:p(10,9),replies:[p(8,10)],
        body:t("Entscheide dich zwischen einem Angriff von rechts und einem isolierten Zug auf der linken Seite der weißen Zweiergruppe. Nutze deine Stärke.", "Choose between attacking from the right or placing an isolated stone to the left of White's pair. Use your strength."),
        success:t("Weiß läuft nach links. Schwarz hat gleichzeitig die rechte Brettseite verstärkt. Das ist ein Gewinn auch ohne Schlag.", "White runs left. Black strengthened the right side at the same time. That is a gain even without capturing.") },
    ]),
  ]},
  {id:"s7-thickness",stage:7,title:t("Eine sichere Außenseite","Thickness"),steps:[
    { ...mark("safe",19,[...SAFE_GROUP,w(15,15)],SAFE_GROUP.map(({x,y})=>p(x,y)),
      t("Tippe auf einen Stein der lebenden schwarzen Gruppe.", "Tap one stone in the living black group."),
      t("Diese Gruppe lebt. Eine sichere Gruppe ist besonders wertvoll als Dicke, wenn ihre Außenseite auch Kämpfe in der Umgebung unterstützt.", "This group lives. A secure group is especially valuable as thickness when its outside strength also helps in nearby fights."),"stone"),selectionCount:1 },
    task("wall-support",19,[...SAFE_GROUP,b(5,3),b(5,4),b(5,5),w(7,5),w(7,6),w(15,3)],"black",[p(6,5)],
      t("Lehn den Angriff auf das weiße Paar an die lange schwarze Außenseite an.", "Lean on the long black outside wall to attack the white pair."),
      t("Der neue Stein verbindet sich mit einer starken Wand. So wird ihre Stärke auf dem restlichen Brett nutzbar.", "The new stone connects to a strong wall. That makes the wall useful beyond its local position."),
      t("Zwischen Wand und weißem Paar liegt ein freier Punkt.", "An empty point lies between the wall and the white pair.")),
  ]},
  {id:"s7-weak-groups",stage:7,title:t("Welche Gruppe braucht Hilfe?","Which group needs help?"),steps:[mark("weak",19,weakStones(19),[p(15,15)],t("Vergleiche Augenraum und Freiheiten. Tippe die schwarze Gruppe an, die zuerst Hilfe braucht.","Compare eye space and liberties. Tap the black group that needs help first."),t("Nicht die Steinzahl entscheidet: Der einzelne Stein unten rechts hat nur eine Freiheit und keine Augen.","Stone count is not decisive: the lone lower-right stone has one liberty and no eyes."),"stone")]},
  {id:"s7-profit",stage:7,title:t("Mit Gewinn angreifen","Attack for profit"),steps:[task("build-wall",19,[b(10,5),b(10,6),w(8,7),w(8,8)],"black",[p(10,7)],
    t("Weiß hat links Platz zum Ausweichen. Verlängere deine schwarze Wand nach unten und dränge Weiß damit von deiner rechten Brettseite weg.", "White has room to run left. Extend your wall downward to push White away from your right side."),
    t("Die Wand schützt zusätzlichen Raum für Schwarz, auch wenn Weiß entkommt.", "The wall protects more space for Black even if White escapes."),
    t("Setze direkt unter die schwarze Wand.", "Play directly below the black wall."))]},
  {id:"s7-moyo",stage:7,title:t("Große Rahmen erkennen","Recognizing large frameworks"),steps:[{...mark("framework",19,framework(19),frameworkInterior(19),t("Markiere drei Punkte im möglichen weißen Rahmen rechts, nicht am linken schwarzen Stein.","Mark three points in White's potential framework on the right, not near the left black stone."),t("Die losen weißen Steine umrahmen Raum, schließen ihn aber nicht ab. Die markierten Punkte sind noch keine sicheren weißen Punkte.","The loose white stones frame space, but do not close it. The marked points are not yet secure White points.")),selectionCount:3}]},
  {id:"s7-invasion",stage:7,title:t("Eine Invasion beginnen","Starting an invasion"),steps:sequence("supported-invasion",19,[w(3,3),w(2,7),b(6,2),b(15,15)],"black",[
    {move:p(2,2),replies:[p(2,3)],body:t("Weiß hat oben links einen Sternpunkt und links weitere Steine. Beginne mit 3–3 und beachte die Unterstützung oben.","White has a star point at the upper left and further support down the left side. Start at 3–3 and note the supporting black stone above."),success:t("Weiß blockiert unten. Schwarz kann sich nun in Richtung der eigenen Steine nach rechts entwickeln.","White blocks below. Black can now develop to the right toward its own stones.")},
    {move:p(3,2),replies:[p(4,3)],body:t("Erweitere in Richtung des schwarzen Steins auf der dritten Reihe von oben.","Extend toward the black stone on the third line from the top."),success:t("Weiß verstärkt seine Außenseite. Der Weg zum schwarzen Unterstützungsstein bleibt offen.","White strengthens its outside. The route to the black supporting stone is still open.")},
    {move:p(4,2),replies:[p(5,3)],body:t("Setze den Lauf nach rechts fort.","Continue running to the right."),success:t("Die nächste freie Stelle kann den Eckstein mit der Unterstützung verbinden.","The next open point can link the corner stone to its support.")},
    {move:p(5,2),body:t("Verbinde die Invasionsgruppe mit dem Unterstützungsstein.","Connect the invading group to its supporting stone."),success:t("Schwarz hat einen Ausweg und zusätzliche Freiheiten. Der umliegende schwarze Stein hat hier die beste Fluchtrichtung verändert.","Black has an exit and extra liberties. The nearby black stone changed the preferred escape direction here.")},
  ])},
  {id:"s7-reduction",stage:7,title:t("Ein Moyo verkleinern","Reducing a moyo"),steps:[
    { ...choose("choose-depth", t("Weiß baut links einen lockeren Rahmen und hat nahe der Mitte Verstärkung. Schwarz hat auf der oberen Seite mehrere Steine. Welcher Plan ist weniger riskant?", "White builds a loose framework on the left and has support near the center. Black has several stones on the upper side. Which plan is less risky?"),
      [t("Tief und allein hineinspielen", "Invade alone and deep"), t("Von der schwarzen oberen Seite verkleinern", "Reduce from Black's upper side")], 1,
      t("Von der eigenen Stärke aus kannst du den Rahmen verkleinern und einen neuen Stein leichter stützen.", "Reducing from your own strength makes the new stone easier to support."),
      t("Prüfe, ob der neue Stein einen Ausweg oder Unterstützung hat.", "Check if the new stone will have an exit or support.")), size: 19, stones: [w(3,7),w(3,14),w(7,10),w(8,11),b(5,3),b(8,3),b(15,15)] },
  ]},
  {id:"s7-tenuki",stage:7,title:t("Tenuki auf großem Brett","Tenuki on a large board"),steps:[task("claim-open-corner",19,[...SAFE_GROUP,w(5,2),w(3,15),w(15,3)],"black",[p(15,15),p(16,15),p(15,16),p(16,16)],
    t("Weiß nähert sich links oben einer lebenden Gruppe. Welche Ecke auf der anderen Brettseite ist noch frei? Besetze sie.", "White approaches a living group at the upper left. Which corner across the board is still open? Claim it."),
    t("Unten rechts beansprucht Schwarz neuen Raum. Die lebende Gruppe bleibt auch ohne Antwort sicher.", "Black claims new space at the lower right. The living group is safe without a reply."),
    t("Unten rechts ist die einzige freie Ecke.", "The lower right is the only open corner."))]},
  {id:"s7-middle-game",stage:7,title:t("Wenn Gruppen in Kontakt kommen","When groups meet"),steps:[info("phase",19,weakStones(19),t("Es gibt keine feste Zugnummer für das Mittelspiel. Wenn Gruppen in Kontakt kommen, werden Angreifen, Verbinden und Verteidigen wichtiger als eine weitere freie Ecke.","There is no fixed move number for the middle game. When groups meet, attacking, connecting, and defending matter more than another open corner.")),task("bridge-under-pressure",19,[b(5,8),b(6,8),b(8,8),b(8,9),w(7,7),w(6,9)],"black",[p(7,8)],
    t("Weiß stößt zwischen deine schwarzen Gruppen. Verbinde sie auf der Höhe der beiden schwarzen Steine links.", "White is pushing between your black groups. Connect them level with the black pair on the left."),
    t("Jetzt teilen beide Gruppen ihre Freiheiten und Weiß kann sie an dieser Stelle nicht mehr trennen.", "The groups now share their liberties and White can no longer split them here."),
    t("Besetze die Lücke zwischen den schwarzen Gruppen.", "Fill the gap between the black groups."))]},
  {id:"s7-endgame",stage:7,title:t("Von Kämpfen zu Grenzen","From fights to boundaries"),steps:[task("last-boundary",19,lastBoundary,"black",[p(8,3)],t("Die großen Gruppen dieser Lehrstellung haben mehrere Augen. Links in der Mitte ist die Grenze noch offen. Schließe die Lücke zur neutralen Mittellinie.","The large groups in this teaching position have several eyes. On the left near the middle, the boundary is still open. Close the gap facing the neutral central line."),t("Jetzt verändert der Zug Gebietspunkte statt das Überleben einer Gruppe. Die Partie ist in der Endspielphase.","The move now changes territory points rather than a group's survival. The game is in its endgame phase."),t("Suche die Öffnung rechts neben dem fehlenden schwarzen Stein auf der vierten Linie von oben.","Look for the opening to the right of the missing black stone on the fourth line from the top."))]},
  {id:"s7-commented-opening",stage:7,title:t("Eine 19×19-Eröffnung durchspielen","Walk through a 19×19 opening"),steps:sequence("opening-record",19,[],"black",[
    {move:p(3,3),replies:[p(15,15)],body:t("Beginne mit Schwarz am 4-4-Punkt links oben. Weiß wählt die gegenüberliegende Ecke.","Start with Black at the upper-left 4-4 point. White chooses the opposite corner."),success:t("Zwei Ecken sind beansprucht, zwei bleiben frei.","Two corners are claimed; two remain open.")},
    {move:p(3,15),replies:[p(15,3)],body:t("Beanspruche links unten eine zweite Ecke. Weiß besetzt die letzte freie Ecke.","Claim a second corner at the lower left. White occupies the final free corner."),success:t("Die Ecksteine sind verteilt. Nun wirken die Züge stärker auf die Seiten.","The corner stones are distributed. Moves now focus more on the sides.")},
    {move:p(2,6),replies:[p(16,12)],body:t("Erweitere vom linken oberen Eckstein entlang der linken Seite, auf der dritten Linie.","Extend from the upper-left corner stone along the left side on the third line."),success:t("Die Seitenerweiterung beansprucht Raum zwischen den Ecken.","The side extension claims space between the corners.")},
    {move:p(6,16),replies:[p(12,2)],body:t("Entwickle jetzt die untere Seite vom linken unteren Eckstein nach rechts.","Now develop the bottom side to the right of the lower-left corner stone."),success:t("Diese Eröffnung verteilt Stärke, ohne schon endgültige Gebietsgrenzen festzulegen.","This opening distributes strength without setting final territory boundaries yet.")},
  ])},
  {id:"s7-first-game",stage:7,title:t("Deine erste 19×19-Partie","Your first 19×19 game"),challenge:true,steps:[{id:"game",kind:"beginner-game",gameSize:19,body:t("Spiele eine vollständige 19×19-Partie gegen den lokalen Beginner Bot. Du kannst das Brett vergrößern, um präzise zu setzen.","Play a full 19×19 game against the local Beginner Bot. You can enlarge the board for precise placement."),task:t("Zwei Pässe, tote Gruppen prüfen, Wertung bestätigen. Ein Sieg ist nicht erforderlich.","Two passes, check dead groups, confirm scoring. A win is not required.")}]},
];
