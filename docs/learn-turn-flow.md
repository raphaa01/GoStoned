# Learning turns: website, Android and iOS

The same curriculum and LessonPlayer serve all three clients.

## Interaction contract

- A correct learner move stays visible for two seconds before exactly the first authored opponent reply plays automatically, including captures and passes. The board and advancement stay locked during this pause; the status explains that the opponent is about to reply.
- After that reply, a following `play` step with `continuePosition: true`, the same size and the same learner colour becomes interactive. No Continue or Show move is needed. The board, history and captures carry forward.
- Restart and leaving the lesson cancel a pending reply. Moves without an authored reply finish immediately.
- A new position/task waits for Continue. Finishing a lesson still requires explicit completion.
- Short trainer lines reveal additional plies with Show next move. Longer records and demonstrations can be paused, stepped through, or jumped between annotated moments. The board stays read-only during playback.
- The consequence of the preceding exchange stays visible alongside the next own instruction.
- Restart restores the current decision's starting position. Resuming without a full move record restarts the short continuous sequence.

## Colour contract

`stableLessonColor` fixes the learner's colour per lesson. Independent exercises authored for the opposite side swap their complete stone colours, ko predecessor and colour words in both German and English copy. Coordinates and rule-engine answers do not change. No client/server permissions are affected.

The alternating-turn introduction is authored as Black → automatic White → learner Black. The Ko introduction demonstrates Black's capture, then keeps the learner as White for the illegal immediate recapture, intervening move and legal recapture. For independent exercises, the task and board refer to the same learner colour.

## Practice

Stage four teaches multiple tactical positions. The lesson player preserves the board and ko history during linked learner decisions. Tests assert actual capture counts (three or four), the single-stone sacrifice, legality, ko, liberty counts and continuous board history. The route still has 120 nodes; these are additional exercises inside existing lessons, not new overwhelming route entries.

## Verification

- Unit tests cover all 120 lessons' fixed learner colours and every continuous transition.
- Shared full-path browser verification solves every lesson on website and mobile, compares the board after the first reply, checks trainer continuations and completes actual browser-worker games. Focused browser tests verify the learner's stone at 1,999 ms, the reply at 2,000 ms, input locking and cancellation on restart/navigation.
- Mobile browser tests cover ladder playback, nets, snapback, ko, the stage-three mixed challenge, and restoring a game after reloading.
- Stage-three life and death tests preserve single-ply trainer reveals. Commented-game tests also cover playback, pause and jumping between annotated moves.
- CI runs the website path against isolated PostgreSQL, checking real account progress, scoring and persistence; mobile tests cover the bundled client used by Android and iOS.

iOS native compilation and physical-device responsiveness require macOS/Xcode and real devices; a successful shared bundle test does not claim those checks.
