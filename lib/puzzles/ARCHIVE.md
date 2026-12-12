# Puzzle catalogs

The active catalog combines the original 61 entries in `imported/gostone-puzzles.json`
with 123 approved JGDB positions in `imported/approved-lab-puzzles.json`. Eleven
approved Lab IDs already had entries in the original import. Their positions and
solution coordinates are retained, with Lab rating estimates attached by ID.
The original bundle's MIT source notice remains alongside it. Each JGDB entry
records its game, move number, source archive checksum and [publisher's public
domain declaration](https://pjreddie.com/projects/jgdb/#usage).

`importedCatalog.ts` validates the supplied playback endpoints and includes
the additional proven alternatives from the node tree. Unknown choices are
never classified as wrong. Legacy positions retain their existing reflections.
New positions keep their original coordinates and use a viewport over the full
19×19 rule board. Both target groups can be marked. Older installed clients
use the full board for these positions. Answers are imported only by
server modules, never shipped in the mobile/web client or unsolved hub views.
The Lab Kyu and Elo estimates retain their scale identifier. The site's adaptive
rating still uses its existing scale, seeded from the imported Kyu.

The previous `curatedCatalog.ts`, `gokyoShumyoCatalog.json`, `gokyoShumyo.ts`,
`dailyCatalog.ts`, `staticDailyPuzzle.ts`, `puzzleService.ts` and generation
worker remain here as an archive, with their original source information and
tests. Public puzzle routes use `importedService.ts` exclusively. Existing
database puzzle rows and attempts are preserved; only the imported UUIDs are
listed publicly. No historical rows or progress are deleted.

Daily practice uses the original 61-entry rotation through 2026-12-12 UTC.
Starting on 2026-12-13 UTC the rotation starts with the first new JGDB entry
and includes all 184 entries. Each date has a deterministic
instance UUID and independent attempts, so a new cycle can be played again
without clearing More puzzles progress. Dated instances use uncategorized
storage and are never listed in the practice queue or sent to generation jobs.
