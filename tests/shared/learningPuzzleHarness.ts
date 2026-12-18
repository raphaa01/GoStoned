import { expect, test } from "@playwright/test";
import { installHarness, assertNoOverflow, USER } from "./boardDesignHarness";
import { IMPORTED_PUZZLES } from "../../lib/puzzles/importedCatalog";
import type { PuzzlePly, PuzzleView } from "../../lib/puzzles/types";
import { emptyLearnProgress } from "../../lib/learn/progress";
import { LEARN_LESSONS } from "../../lib/learn/curriculum";

export function registerLearningPuzzleTests(mobile: boolean) {
  // The website's server-side account gate is exercised by verify-learn-browser
  // with a real PostgreSQL session; a client API mock cannot authorize it.
  if (mobile) test("learning opens at current progress and exposes every later locked stage", async ({page}) => {
    await installHarness(page);
    const currentIndex = LEARN_LESSONS.findIndex((lesson) => lesson.id === "s2-ending");
    const completed = LEARN_LESSONS.slice(0, currentIndex).map((lesson) => lesson.id);
    const current = LEARN_LESSONS[currentIndex];
    const progress={...emptyLearnProgress(),completedLessonIds:completed,currentLessonId:current.id,updatedAt:new Date().toISOString()};
    await page.route("**/api/learn/progress",async(route)=>route.fulfill({json:{ok:true,progress}}));
    await page.goto("/de/learn");
    await expect(page.locator(".learn-route-node")).toHaveCount(LEARN_LESSONS.length);
    const node=page.locator('.learn-route-node[aria-current="step"]');
    await expect(node).toContainText(current.title.de);
    await expect.poll(async()=>{const box=await node.boundingBox();return !!box && box.y>0 && box.y+box.height<page.viewportSize()!.height-100;}).toBe(true);
    const locked=page.locator(".learn-path-stage.is-locked").first();
    await expect(locked.locator(".learn-route-node").first()).toBeDisabled();
    await locked.scrollIntoViewIfNeeded();
    await expect(locked.getByRole("heading")).toBeVisible();
    await expect.poll(async()=>{const currentBox=await node.boundingBox();const futureBox=await locked.boundingBox();return futureBox!.y>currentBox!.y;}).toBe(true);
    await assertNoOverflow(page);
    await page.locator(".learn-next-dock__button").click();
    await expect(page.getByRole("heading",{name:current.title.de,exact:true})).toBeVisible();
    await page.getByRole("button",{name:"Lernpfad",exact:true}).click();
    await expect(node).toContainText(current.title.de);
    await expect.poll(async()=>{const box=await node.boundingBox();return !!box&&box.y>0&&box.y<page.viewportSize()!.height-100;}).toBe(true);
  });

  test("practice places immediately, replays a wrong branch, and advances after solving", async({page})=>{
    await installHarness(page);
    const source=IMPORTED_PUZZLES.find((puzzle)=>puzzle.paths[0].line.length>2 && puzzle.paths[1].line.length===6 && puzzle.paths[1].line.every((ply)=>ply.move!=="pass"))!;
    const wrong=source.paths[1].line;
    let progress:PuzzlePly[]=[];
    let revision=0;
    let solved=false;
    let attempts=0;
    let releaseAttempt: (() => void) | undefined;
    const delayedReply = new Promise<void>((resolve) => { releaseAttempt = resolve; });
    const view=():PuzzleView=>({id:source.id,kind:"practice",category:null,rankKyu:source.rankKyu,collectionOrder:1,dailyDate:null,boardSize:19,toPlay:source.toPlay,board:source.board,difficulty:"beginner",publishedAt:"2026-10-07T00:00:00Z",attemptCount:attempts,solved,firstAttemptCorrect:false,variationProgress:progress,variationRevision:revision,solution:solved?{...source.paths[0].line[0],line:source.paths[0].line,explanation:source.paths[0].explanation}:null,viewportSize:source.viewportSize,targetStones:source.target,goal:source.goal,goalLabel:source.goalLabel});
    await page.route("**/api/puzzles**",async(route)=>{
      const request=route.request();
      if(new URL(request.url()).pathname.endsWith("/attempt")) {
        const move=request.postDataJSON();
        expect(move.revision).toBe(revision);
        attempts++;revision++;
        let outcome="continue";
        let displayLine:PuzzlePly[]=[];
        if(move.action==="undo") {progress=progress.slice(0,-2);}
        else if(!progress.length && move.x===wrong[0].x && move.y===wrong[0].y) {
          outcome="retry";
          displayLine=wrong;
        }
        else {
          const line=source.paths[0].line;
          expect({x:move.x,y:move.y}).toEqual({x:line[progress.length].x,y:line[progress.length].y});
          progress=line.slice(0,progress.length+2);displayLine=progress;
          if(progress.length===line.length) {outcome="solved";solved=true;}
        }
        if (attempts === 1) await delayedReply;
        await route.fulfill({json:{ok:true,actor:USER.playerKey,attempt:{puzzleId:source.id,correct:outcome!=="retry",outcome,solved,attemptCount:attempts,firstAttemptCorrect:false,variationProgress:progress,variationRevision:revision,displayLine,displayLineIsComplete:true,feedback:null,solution:view().solution}}});
      } else {
        const current=view();
        await route.fulfill({json:{ok:true,actor:USER.playerKey,status:"ready",mode:"practice",expectedPerCategory:0,categoryCounts:{},dailyCycleLength:61,puzzles:[{...current,id:"already-solved",solved:true},current,{...current,id:"remaining",toPlay:source.toPlay==="black"?"white":"black",rankKyu:5,collectionOrder:2,solved:false,solution:null}]}});
      }
    });
    await page.goto("/puzzles?mode=practice");
    const board=page.locator(".go-board");
    await expect(board).toBeVisible();
    const boardBox = (await board.boundingBox())!;
    const columns = await board.locator(".board-coordinate--column").first().boundingBox();
    const rows = await board.locator(".board-coordinate--row").first().boundingBox();
    expect(columns!.y + columns!.height).toBeLessThanOrEqual(boardBox.y);
    expect(rows!.x + rows!.width).toBeLessThanOrEqual(boardBox.x);
    await expect(page.getByText("Choose a category",{exact:true})).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Pass", exact: true })).toHaveCount(0);
    await expect(page.getByText(/^Problem \d+ of \d+$/)).toHaveCount(0);
    await expect(page.getByText(source.goal.en, { exact: true })).toHaveCount(0);
    await expect(page.getByText(source.goalLabel.en, { exact: true })).toBeVisible();
    const retry = page.getByRole("button", { name: "Try again", exact: true });
    await expect(retry).toBeDisabled();
    const point=(ply:PuzzlePly)=>board.getByRole("row").nth(ply.y).getByRole("gridcell").nth(ply.x);
    const play=async(ply:PuzzlePly)=>{
      await Promise.all([page.waitForResponse((response)=>response.url().endsWith("/attempt")),point(ply).click()]);
      await expect(page.getByRole("region",{name:"Find the strongest move.",exact:true})).toHaveAttribute("aria-busy","false");
    };
    const firstAttempt = page.waitForResponse((response)=>response.url().endsWith("/attempt"));
    try {
      await point(source.paths[0].line[0]).click();
      await expect(point(source.paths[0].line[0])).toHaveAccessibleName(/stone.*last move/i);
      await expect(page.getByText("Checking move…",{exact:true})).toBeVisible();
    } finally {
      releaseAttempt?.();
    }
    await firstAttempt;
    await expect(page.getByText("Not quite.",{exact:true})).toHaveCount(0);
    await expect(retry).toBeDisabled();
    await page.getByRole("button",{name:"Undo move",exact:true}).click();
    await expect.poll(()=>progress.length).toBe(0);
    await play(wrong[0]);
    await expect(page.getByText("Not quite.",{exact:true})).toBeVisible();
    await expect(retry).toBeEnabled();
    const replay = page.getByRole("group",{name:"Review the mistake"});
    await expect(replay).toContainText("1/6");
    await expect(point(wrong[0])).toHaveAccessibleName(/stone.*last move/i);
    await replay.getByRole("button",{name:"Next move"}).click();
    await expect(replay).toContainText("2/6");
    await expect(point(wrong[1])).toHaveAccessibleName(/stone.*last move/i);
    await replay.getByRole("button",{name:"Previous move"}).click();
    await expect(replay).toContainText("1/6");
    await page.getByRole("button",{name:"Undo move",exact:true}).click();
    await expect(page.getByText("Not quite.",{exact:true})).toHaveCount(0);
    for(const ply of source.paths[0].line.filter((ply)=>ply.color===source.toPlay))await play(ply);
    await expect.poll(()=>solved).toBe(true);
    await expect(retry).toBeDisabled();
    await expect(page.getByText("Correct.", { exact: true })).toBeVisible();
    await page.getByRole("button",{name:"Next problem",exact:true}).click();
    await expect(page.getByText(source.toPlay === "black" ? "White to play" : "Black to play", { exact: true })).toBeVisible();
    await assertNoOverflow(page);
  });

  test("an approved rescue uses both marked groups and submits full-board coordinates from its crop", async ({ page }) => {
    await installHarness(page);
    const source = IMPORTED_PUZZLES.find((puzzle) => puzzle.viewportOrigin && puzzle.secondaryTarget?.length
      && puzzle.goal.en.startsWith("Connect the weak group"))!;
    const origin = source.viewportOrigin!;
    const line = source.paths[0].line;
    const view: PuzzleView = {
      id: source.id, kind: "practice", category: null, rankKyu: source.rankKyu, collectionOrder: source.order,
      dailyDate: null, boardSize: 19, toPlay: source.toPlay, board: source.board, difficulty: "intermediate",
      publishedAt: "2026-12-12T00:00:00Z", attemptCount: 0, solved: false, firstAttemptCorrect: null,
      variationProgress: [], variationRevision: 0, solution: null, goal: source.goal, goalLabel: source.goalLabel,
      viewport: { ...origin, size: source.viewportSize }, targetStones: [...source.target, ...source.secondaryTarget!],
      secondaryTargetStones: source.secondaryTarget, labEstimate: source.labEstimate,
    };
    await page.route("**/api/puzzles**", async (route) => {
      if (route.request().method() === "POST") {
        const move = route.request().postDataJSON();
        const ply = line[move.revision * 2];
        expect({ x: move.x, y: move.y }).toEqual({ x: ply.x, y: ply.y });
        const progress = line.slice(0, move.revision * 2 + 2);
        const solved = progress.length === line.length;
        await route.fulfill({ json: { ok: true, actor: USER.playerKey, attempt: {
          puzzleId: source.id, correct: true, outcome: solved ? "solved" : "continue", solved,
          attemptCount: move.revision + 1, firstAttemptCorrect: solved ? true : null, variationProgress: progress,
          variationRevision: move.revision + 1, displayLine: progress, displayLineIsComplete: true, feedback: null,
          solution: solved ? { ...line[0], line, explanation: source.paths[0].explanation } : null,
        } } });
        return;
      }
      await route.fulfill({ json: { ok: true, actor: USER.playerKey, status: "ready", mode: "practice",
        expectedPerCategory: 0, categoryCounts: {}, dailyCycleLength: IMPORTED_PUZZLES.length, puzzles: [view] } });
    });
    await page.goto("/puzzles?mode=practice");
    const board = page.locator(".go-board");
    const puzzleRegion = page.getByRole("region", { name: "Find the strongest move.", exact: true });
    await expect(board).toHaveAttribute("data-visible-size", String(source.viewportSize));
    await expect(board.locator(".puzzle-target-mark")).toHaveCount(view.targetStones!.length);
    await expect(page.getByText(source.goalLabel.en, { exact: true })).toBeVisible();
    for (const ply of line.filter((move) => move.color === source.toPlay)) {
      const cell = board.getByRole("row").nth(ply.y - origin.y).getByRole("gridcell").nth(ply.x - origin.x);
      await expect(cell).toHaveAccessibleName(new RegExp(ply.move, "i"));
      await Promise.all([page.waitForResponse((response) => response.url().endsWith("/attempt")), cell.click()]);
      await expect(puzzleRegion).toHaveAttribute("aria-busy", "false");
    }
    await expect(page.getByText("Correct.", { exact: true })).toBeVisible();
    await assertNoOverflow(page);
  });
}
