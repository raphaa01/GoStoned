# Eröffnungskurse in GoStone

Website und Capacitor-App binden `LearnSections` in die bestehende Learn-Seite ein. Die Kurse verwenden `InteractiveLearnBoard`, `LearnTeacher` und die Regeln aus `lessonEngine.ts`. Die Trainerantworten stammen aus dem Kurskatalog und werden lokal abgespielt.

## Einen Kurs ergänzen

1. Lege das Kursobjekt nach `OpeningCourse` in `lib/learn/openings.ts` an und registriere es in `openingCourses`. `type` und `category` bilden die Gruppen der Bibliothek. `size` unterstützt 9, 13 und 19. Verwende dauerhafte IDs für Kurse, Lektionen und Varianten.
2. Definiere Ausgangsstellungen, Zugfolgen und Quellen. Koordinaten verwenden GTP mit ausgelassenem I. Die Ausgangsstellung der 3-3-Invasion liegt oben links. `context` bindet eine Fortsetzung an eine bestimmte Ausgangsstellung. Erläutere Varianten und ihre Zugreihenfolgen mit kurzen deutschen und englischen Kommentaren.
3. Setze pro Lektion Theorie, geführte Praxis, selbstständige Praxis und nach Bedarf Transferaufgaben. `unlockedBy` schaltet eine Variante nach Abschluss ihrer Lektion fürs freie Training frei. Eine Übung kann am Anfang oder mit einem bereits gespielten Präfix starten und nach einer festen Zahl Züge enden.
4. Verwende relative Begriffe wie „am Rand“ oder „vor dem Kopf der Kette“. `displayPoint` transformiert Steine, Antworten, Markierungen und Pfeile. `roleColor` folgt dem Farbwechsel.
5. Führe `npm test` und die Browserprüfungen aus. `validateOpeningCourse` spielt Theorie, Trainingsvarianten und Transferlösungen über die Go-Regeln durch. Ergänze bei taktischen Aufgaben Tests, die das eigentliche Ergebnis belegen, zum Beispiel die Zahl geschlagener Steine.

Der Variantenbaum entsteht aus gemeinsamen Zugpräfixen. Mehrere Reihenfolgen dürfen zur selben Stellung führen. Die Sprung- und Schiebevarianten des ersten Kurses teilen sich dafür den Kommentar beim Abbiegen und behalten ihre getrennte Historie. Das Lernbrett prüft beim Abspielen Zugrecht, Schläge, Selbstmord und einfaches Ko. Eine künftige Lektion mit Superko braucht eine explizite Regelwahl samt Historie ab der Ausgangsstellung.

SGF eignet sich für die Übernahme und den Austausch von Brettstellungen und Verzweigungen. Die Kursdefinition speichert zusätzlich Lernziele, Bewertungen, Hinweise, freigeschaltete Varianten und Transferaufgaben. Wenn SGF als Quelle dient, übertrage Setup, Zugrecht und Reihenfolge in diese Daten und prüfe die Fortsetzung mit der Regelengine.

## Fortschritt und Training

`GET/PUT /api/learn/progress` synchronisiert Kursdaten über das bestehende Konto. Migration `063` ergänzt `learn_progress.opening_progress`. Abschluss und betrachtete Theorieschritte werden vereinigt, das jüngste Lesezeichen gewinnt und Versuche werden anhand ihrer ID zusammengeführt. Die Fortschrittsdaten des Lernpfads behalten ihre eigenen Zeitstempel. Lokale Änderungen bleiben bis zur erneuten Kontosynchronisierung verfügbar.

Der Kurs behandelt Lektionsabschluss und Beherrschung getrennt. Rechts und links gespiegelte Stellungen verwenden dieselben Lernwerte, Angreifer und Verteidiger eigene Werte. Geführte Praxis, einzelne Positionen und Transfer zählen für die Erkennung von Schwachstellen. Kürzlich verfehlte Transferaufgaben können in diesem Trainingsmodus erneut vorkommen. Für die Wiederholungsintervalle zählen vollständige, selbstständig gelöste Zugfolgen. Mehrere Durchläufe am selben Tag zählen als eine erfolgreiche Wiederholung. Die jüngsten Versuche pro Variante, Rolle und Übungsart bleiben erhalten.

## Fachliche Referenzen für die direkte 3-3-Invasion

| Kursinhalt | Referenz |
| --- | --- |
| Gerade Verlängerung bis F18 | [Online Go Server Joseki 331](https://online-go.com/joseki/331), [Diagramm 20 und Spielzugerklärung](https://forums.online-go.com/t/19x19-for-beginners-series-part-4-joseki-basics/31713) |
| Hane mit zusätzlichem Schieben bis G17 und Entscheidung über den nächsten Zug | [Google DeepMind, Diagr. 3–6 von Lucas Baker und Fan Hui](https://deepmind.google/blog/innovations-of-alphago/) |
| Doppel-Hane mit Gegenatari auf D18 | [Online Go Server Joseki 56057](https://online-go.com/joseki/56057), [Diagramme 21–23](https://forums.online-go.com/t/19x19-for-beginners-series-part-4-joseki-basics/31713) |
| Gerade Verlängerung, Ein-Punkt-Sprung und Schieben mit Übergang zur gemeinsamen Endform | [KataGo 1.17.0](https://github.com/lightvector/KataGo/releases/tag/v1.17.0) |

Für die lokale KataGo-Prüfung wurden japanische Regeln, 6,5 Komi, das Modell `b10c384h6nbttflrs` und 320 Visits pro Stellung verwendet. In der Ausgangsstellung mit vier Hoshi waren E16, E17 und F17 nach `C17 C16 D17` plausible Antworten des Verteidigers. Nach `C17 C16 D17 E16` erschienen sowohl der sofortige Springerschritt F18 als auch das Schieben E17. Die beiden Reihenfolgen `F17 E17 E16 F18` und `E16 E17 F17 F18` führen nach den ersten drei Zügen zur gleichen Endform.

Im Ganzbrettbeispiel mit Unterstützung auf einer Brettseite bevorzugte die Suche den Block C16 gegenüber D17. Nach der kurzen Grundform tauchten die Invasionen R17 und C3 unter den untersuchten Zügen auf. Das sind Beispiele für die gezeigten Stellungen. Die Farbwechsel und Rotationen verändern ihre lokale Geometrie nicht.

Beim Doppel-Hane spielt KataGo nach dem Gegenatari auch den Fang auf F19. Der Kurs zeigt die Folge des anschließenden Atari und lässt die Außenpartei die beiden Steine schlagen, wenn die Antwort ausbleibt. Ein zweites Beispiel lässt die Außenpartei ein Atari übersehen und überprüft den einzelnen geschlagenen Stein. Solche Fehlerpfade sind Teil der Lektion und erscheinen beim freien Training nur als erklärte Abweichung.

## Browserprüfungen

- Website mit isoliertem lokalem PostgreSQL und gestarteter Produktionsversion auf Port 3101. Setze `DATABASE_URL`, `GOSTONE_SMOKE_DATABASE_NAME` und `GOSTONE_SMOKE_DATABASE_ROLE` auf die lokale Testdatenbank. `npx playwright test --config playwright.review.config.ts openings.spec.ts`
- Capacitor-Weboberfläche nach `npm run mobile:build`. `npx playwright test --config playwright.mobile-board-designs.config.ts openings.spec.ts`
