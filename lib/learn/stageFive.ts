import type { LearnLesson } from "./curriculum";
import { commentedGame } from "./commentedGames";
import { b, w, p, t, task, mark, info, choose, sequence } from "./laterLessonTools";
import { attack, bigEndgame, connect, cut, endgameStones, extension, rescue, SAFE_GROUP, tenuki } from "./strategicPositions";

const opening = task("space", 9, [], "black", [p(3, 3), p(4, 4), p(5, 5), p(3, 5), p(5, 3)],
  t("Auf 9×9 wirken frühe Steine bis in die Mitte. Spiele auf einen der zentralen 4-4-Punkte oder in die Mitte.", "On 9×9, early stones reach toward the center. Play a central 4-4 point or the center."),
  t("Der Stein wirkt in mehrere Richtungen. Das ist ein spielbarer Start, nicht der einzig beste Zug.", "The stone works in several directions. This is a playable start, not the only best move."),
  t("Am äußersten Rand wirkt der erste Stein nur in wenige Richtungen. Beanspruche anfangs Raum weiter innen.", "At the very edge, the first stone works in fewer directions. Claim space further inside first."));
const tiger = sequence("tiger", 5, [b(0, 2), b(1, 2), b(2, 1)], "black", [
  { move:p(3,2),replies:[p(2,2)],body:t("Ergänze rechts vom Mittelpunkt den dritten schwarzen Stein. Die drei Steine umgreifen dann die Mitte.","Add the third black stone to the right of the center. The three stones then surround the center."),success:t("Diese Form heißt Tigermaul. Weiß ist in die Mitte geschnitten und steht dort im Atari.","This shape is a tiger's mouth. White cut into the center and is in atari there.")},
  { move:p(2,3),body:t("Schlage den weißen Schnittstein auf seiner letzten Freiheit.","Capture the white cutting stone on its last liberty."),success:t("Der Schnitt hält nicht: Schwarz schlägt ihn. Die Form bietet eine taktisch geschützte Verbindung.","The cut does not hold: Black captures it. The shape offers a tactically protected connection.")},
]);
const bambooStones = [b(1,1),b(1,2),b(3,1),b(3,2)];
export const STAGE_FIVE: readonly LearnLesson[] = [
  {id:"s5-opening",stage:5,title:t("Die ersten Züge auf 9×9","First moves on 9×9"),steps:[opening,{...opening,id:"reply",stones:[w(3,3)],targets:[p(5,5),p(5,3),p(3,5),p(4,4)],body:t("Weiß hat den 4–4-Punkt links oben besetzt. Wähle einen der drei übrigen 4–4-Punkte oder den Mittelpunkt.","White took the upper-left 4–4 point. Choose one of the other three 4–4 points or the center.")}]},
  {id:"s5-too-close",stage:5,title:t("Zu dicht spielen","Playing too close"),steps:[
    info("crowded",9,[b(2,2),b(2,3),b(3,2),b(3,3)],t("Diese vier Steine sichern fast denselben kleinen Bereich. Ein weiterer Stein direkt daneben würde kaum neues Brett erreichen.","These four stones protect almost the same small region. Another stone directly beside them would reach little new board.")),
    extension(9),
  ]},
  {id:"s5-too-far",stage:5,title:t("Zu weit auseinander","Playing too far apart"),steps:[cut(9),connect(9)]},
  {id:"s5-territory-influence",stage:5,title:t("Gebiet und Einfluss","Territory and influence"),steps:[
    mark("points",9,[b(0,2),b(1,2),b(2,2),b(2,1),b(2,0),w(6,6)],[p(0,0),p(1,0),p(0,1),p(1,1)],t("Markiere die vollständig umschlossenen schwarzen Gebietspunkte oben links.","Mark the fully surrounded black territory points at the upper left."),t("Vier konkrete Punkte. Niedrige Steine können den Rand zum Umschließen nutzen.","Four concrete points. Low stones can use the edge to surround territory.")),
    mark("outside",9,[b(3,2),b(3,3),b(3,4),w(6,6)],[p(3,2),p(3,3),p(3,4)],t("Diese Wand hat noch kein geschlossenes Gebiet. Markiere die schwarzen Steine, die nach außen wirken.","This wall has no enclosed territory yet. Mark the black stones facing outward."),t("Die Wand kann nahe Kämpfe unterstützen. Einfluss ist keine Sammlung bereits sicherer Gebietspunkte.","The wall can support nearby fights. Influence is not a collection of already secure territory points."),"stone"),
  ]},
  {id:"s5-attack",stage:5,title:t("Angreifen ohne Töten","Attacking without killing"),steps:[attack(9)]},
  {id:"s5-defend",stage:5,title:t("Eigene schwache Gruppen","Your weak groups"),steps:[rescue(9)]},
  {id:"s5-urgent",stage:5,title:t("Dringend oder groß?","Urgent or big?"),steps:[
    { ...mark("urgent-group",9,[b(1,5),b(1,6),b(6,2),w(0,5),w(1,4),w(2,5),w(0,6),w(2,6),w(7,2)],[p(1,5),p(1,6)],
      t("Unten ist eine Ecke frei. Welche schwarze Gruppe muss trotzdem zuerst versorgt werden? Tippe einen ihrer Steine an.", "A corner at the bottom is open. Which black group still needs help first? Tap one of its stones."),
      t("Das Paar links hat nur eine Freiheit. Eine freie Ecke kann warten, wenn hier zwei Steine sofort fallen würden.", "The pair on the left has only one liberty. An open corner can wait when these two stones could fall immediately."), "stone"), selectionCount: 1 },
  ]},
  {id:"s5-tenuki",stage:5,title:t("Woanders spielen / Tenuki","Playing elsewhere / tenuki"),steps:[tenuki(9)]},
  {id:"s5-sente-gote",stage:5,title:t("Sente und Gote","Sente and gote"),steps:[
    { ...choose("force-or-tenuki", t("Weiß hat eine Freiheit. Schwarz droht mit dem Schlag. Weiß kann anderswo mehr gewinnen. Muss Weiß den einzelnen Stein retten?", "White has one liberty. Black threatens to capture. White can gain more elsewhere. Must White save the single stone?"),
      [t("Ja, auf jedes Atari antworten", "Yes, answer every atari"), t("Nein, den kleinen Stein abwägen", "No, weigh the value of the small stone")], 1,
      t("Eine Drohung ist nur dann Sente, wenn der Gegner Grund hat, darauf zu antworten.", "A threat is sente only when the opponent has a reason to answer it."),
      t("Vergleiche den Wert des bedrohten Steins mit dem Zug auf dem übrigen Brett.", "Compare the threatened stone's value with the move elsewhere.")), size: 9, stones: [w(2,2),b(2,1),b(1,2),b(3,2)] },
    ...sequence("force",9,[w(2,2),b(2,1),b(1,2)],"black",[
      {move:p(3,2),replies:[p(2,3)],body:t("Setze Weiß rechts ins Atari. Ohne Antwort würde der Stein geschlagen.","Put White in atari from the right. Without a reply, the stone would be captured."),success:t("Weiß musste erweitern, um diesen Stein zu behalten. Schwarz ist wieder am Zug: Dieser Austausch war Sente.","White had to extend to keep this stone. Black can move again: this exchange was sente.")},
    ]),
    task("quiet",9,[b(2,4),b(4,4)],"black",[p(3,4)],t("Verbinde hier die beiden schwarzen Seiten. Der Zug droht Weiß nichts unmittelbar.","Connect the two black sides here. This move threatens nothing immediately against White."),t("Weiß muss nicht antworten und kann woanders spielen. Ein solcher lokaler Abschluss heißt Gote.","White need not respond and can play elsewhere. Such a local finish is gote."),t("Besetze die Verbindungslücke.","Fill the connecting gap.")),
  ]},
  {id:"s5-shape",stage:5,title:t("Abstand und Verbindung","Spacing and connection"),steps:[task("one-space-jump",9,[b(3,3),b(6,4),w(1,3)],"black",[p(5,3)],
    t("Weiß drückt von links. Springe vom mittleren schwarzen Stein einen freien Punkt weit nach rechts, in Richtung deiner Unterstützung.", "White presses from the left. Make a one-space jump right from the middle black stone, toward your support."),
    t("Der Sprung entwickelt die Gruppe schneller als ein direktes Anlegen. Die Lücke ist noch kein fester Anschluss.", "The jump develops the group faster than a solid extension. The gap is still open."),
    t("Lass zwischen dem mittleren Stein und deinem Zug genau einen Punkt offen.", "Leave exactly one empty point between the middle stone and your move."))]},
  {id:"s5-empty-triangle",stage:5,title:t("Leeres Dreieck","Empty triangle"),steps:[
    mark("crowded-three",5,[b(1,1),b(2,1),b(1,2)],[p(1,1),p(2,1),p(1,2)],t("Markiere die drei schwarzen Steine um den leeren Eckpunkt des kleinen Dreiecks.","Mark the three black stones around the empty corner of the small triangle."),t("Diese Form heißt leeres Dreieck. Die drei Steine haben zusammen sieben Freiheiten.","This shape is an empty triangle. The three stones have seven liberties together."),"stone"),
    { ...choose("efficient-three", t("Wie viele Freiheiten hat die gerade Dreiergruppe gegenüber den sieben Freiheiten des leeren Dreiecks?", "How many liberties does the straight group have compared with the seven of the empty triangle?"),
      [t("6", "6"), t("7", "7"), t("8", "8")], 2,
      t("Acht. Die drei Steine berühren acht verschiedene leere Punkte. Das Dreieck kann beim Verbinden trotzdem nützlich sein.", "Eight. The three stones touch eight different empty points. The triangle can still help when it connects stones."),
      t("Zähle jeden freien direkten Nachbarn genau einmal.", "Count each empty direct neighbor once.")), size: 5, stones: [b(1,2),b(2,2),b(3,2)] },
  ]},
  {id:"s5-tiger-mouth",stage:5,title:t("Tigermaul","Tiger's mouth"),steps:tiger},
  {id:"s5-bamboo",stage:5,title:t("Bambusverbindung","Bamboo joint"),steps:[
    ...sequence("bamboo-top",5,bambooStones,"white",[{move:p(2,1),replies:[p(2,2)],body:t("Versuche als Weiß, oben zwischen die schwarzen Paare zu schneiden.","As White, try cutting between the black pairs at the upper gap."),success:t("Schwarz verbindet durch die andere Lücke. Ein einzelner Schnitt trennt die Paare nicht.","Black connects through the other gap. A single cut does not separate the pairs.")}]),
    ...sequence("bamboo-bottom",5,bambooStones,"white",[{move:p(2,2),replies:[p(2,1)],body:t("Versuche jetzt den unteren Schnitt.","Now try the lower cut."),success:t("Schwarz verbindet diesmal oben. Diese gegenseitig geschützten Verbindungen heißen Bambusverbindung.","Black connects above this time. These mutually protected connections are a bamboo joint.")}]),
  ]},
  {id:"s5-endgame",stage:5,title:t("Die Grenzen fertigstellen","Finishing boundaries"),steps:[info("phase",9,endgameStones(9),t("Hier betrachten wir zwei offene lokale Grenzen. Im Endspiel sind große Kämpfe geklärt; die Züge verändern vor allem die Gebietsränder.","Here we examine two open local boundaries. In the endgame, major fights are settled; moves mainly change territory edges.")),task("close-corner",9,endgameStones(9),"black",[p(8,7)],
    t("Schließe die kleine Öffnung an der rechten Kante unten. Danach bestimmst du den gewonnenen Gebietspunkt.", "Close the small gap on the lower right edge. Then identify the territory point gained."),
    t("Schwarz grenzt den letzten freien Eckpunkt ab.", "Black encloses the one empty corner point."),
    t("Die Öffnung liegt auf der rechten Randlinie, oberhalb des letzten Eckpunkts.", "The gap is on the right edge, just above the corner.")),
    mark("corner-point",9,[...endgameStones(9),b(8,7)],[p(8,8)],
      t("Welchen Gebietspunkt hat der letzte Zug gewonnen?", "Which territory point did the last move gain?"),
      t("Der gesetzte Stein schließt die Grenze. Der leere Eckpunkt daneben zählt.", "The played stone closes the boundary. The adjacent empty corner point scores.")),
  ]},
  {id:"s5-big-endgame",stage:5,title:t("Größere Endspielzüge","Larger endgame moves"),steps:[
    { ...choose("deny-or-gain", t("Wenn Weiß zuerst auf die obere Öffnung setzt, bleibt der Körper der schwarzen Ecke offen. Welche zwei Ergebnisse musst du vergleichen?", "If White plays at the upper gap first, Black's corner remains open. Which two outcomes should you compare?"),
      [t("Schwarz schließt oder Weiß verhindert den Abschluss", "Black closes or White prevents the close"), t("Nur Schwarz schließt die Grenze", "Only Black closes the boundary")], 0,
      t("Spiele zuerst den schwarzen Abschluss und vergleiche danach die weiße Stellung.", "Play Black's close first, then compare White's position."),
      t("Der Wert hängt davon ab, was beide Farben mit demselben Zugpunkt erreichen.", "The value depends on what both colors achieve at the same point.")), size: 9, stones: endgameStones(9) },
    bigEndgame(9),
    mark("four",9,[...endgameStones(9),b(2,0)],[p(0,0),p(1,0),p(0,1),p(1,1)],t("Markiere die vier Punkte, die die geschlossene obere Grenze jetzt umschließt.","Mark the four points now enclosed by the closed upper boundary."),t("Vier Gebietspunkte sind sichtbar eingeschlossen. Zähle beim Vergleichen die leeren Schnittpunkte.","Four territory points are visibly enclosed. Compare by counting empty intersections.")),
    info("white-first",9,[...endgameStones(9),w(2,0)],
      t("Wenn Weiß zuerst besetzt, begrenzt keine Farbe den Innenraum allein. Schwarz hat dort vier Punkte nach eigenem Abschluss und vorerst null nach diesem weißen Zug. Lies mögliche Anschlusszüge mit.", "If White gets there first, neither color surrounds the inside alone. Black has four points after closing and zero for now after this white move. Read any follow-ups too.")),
  ]},
  {id:"s5-count",stage:5,title:t("Grob zählen","Estimating the score"),steps:[
    mark("black",9,[...SAFE_GROUP,w(8,6),w(7,6),w(6,6),w(6,7),w(6,8)],[p(1,2),p(3,2)],t("Beginne mit den beiden sicheren schwarzen Augenpunkten. Markiere sie.","Start with the two secure black eye points. Mark them."),t("Hier sind zwei schwarze Punkte sicher; offener Raum außerhalb der Gruppe ist noch nicht automatisch Gebiet.","These two black points are secure; open space outside is not automatically territory yet.")),
    mark("white",9,[...SAFE_GROUP,w(8,6),w(7,6),w(6,6),w(6,7),w(6,8)],[p(7,7),p(8,7),p(7,8),p(8,8)],t("Markiere das geschlossene weiße Eckgebiet unten rechts.","Mark White's enclosed lower-right corner territory."),t("Vier weiße Gebietspunkte plus 6,5 Komi, gegenüber zwei sicheren schwarzen Punkten. Die offenen Bereiche bleiben für die Schätzung unentschieden.","Four white territory points plus 6.5 komi, versus two secure black points. The open regions remain undecided in the estimate.")),
  ]},
  {id:"s5-commented-game",stage:5,title:t("Eine 9×9-Partie durchspielen","Walk through a 9×9 game"),steps:commentedGame(9)},
  {id:"s5-win-game",stage:5,title:t("9×9-Übungspartie","9×9 practice game"),challenge:true,steps:[{id:"game",kind:"beginner-game",gameSize:9,body:t("Spiele eine vollständige 9×9-Partie gegen den GoStone Beginner Bot. Ein Sieg ist ein freiwilliges Ziel.","Play a complete 9×9 game against the GoStone Beginner Bot. Winning is an optional goal."),task:t("Werte die Partie aus und prüfe danach einen Lernmoment.","Score the game and then review a learning moment.")}]},
];
