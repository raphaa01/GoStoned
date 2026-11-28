import { expect, test, type Page } from "@playwright/test";
import { installHarness, assertNoOverflow } from "../shared/boardDesignHarness";
import { emptyLearnProgress, LEARN_LESSON_IDS } from "../../lib/learn/progress";
import { lessonById, line, type LearnLesson } from "../../lib/learn/curriculum";
import { continuesOwnTurn } from "../../lib/learn/lessonFlow";

async function openLesson(page: Page, id: LearnLesson["id"]) {
  await installHarness(page);
  const index = LEARN_LESSON_IDS.indexOf(id as typeof LEARN_LESSON_IDS[number]);
  const progress = { ...emptyLearnProgress(), completedLessonIds: LEARN_LESSON_IDS.slice(0, index),
    currentLessonId: id, updatedAt: new Date().toISOString() };
  await page.route("**/api/learn/progress", async (route) => route.fulfill({ json: { ok: true, progress } }));
  await page.goto("/de/learn");
  await expect(page.locator(".mobile-splash")).toHaveAttribute("aria-hidden", "true");
  const lesson = lessonById(id);
  await page.locator(`#learn-stage-${lesson.stage} .learn-route-node`).filter({
    has: page.getByText(line(lesson.title, "de"), { exact: true }),
  }).click();
  return lessonById(id);
}

for (const id of ["s4-ladder", "s4-net", "s4-snapback", "s2-ko", "s3-challenge"] as const) {
  test(`${id}: own turns stay the same colour, replies are automatic, Continue only changes tasks`, async ({ page }) => {
    const lesson = await openLesson(page, id);
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const player = page.locator(".learn-player");
    const learnerColor = lesson.steps.find((step) => step.kind === "play" || step.kind === "illegal")!.toPlay;
    for (const [index, step] of lesson.steps.entries()) {
      await expect(player).toHaveAttribute("data-step-id", step.id);
      if (step.kind === "info") {
        await expect(player).toHaveAttribute("data-mode", "info");
        await page.getByRole("button", { name: index === lesson.steps.length - 1 ? "Lektion abschließen" : "Weiter", exact: true }).click();
        continue;
      }
      await expect(player).toHaveAttribute("data-mode", "action");
      if (step.kind === "play" || step.kind === "illegal") {
        await expect(player).toHaveAttribute("data-player-color", learnerColor!);
        await expect(player.locator(".learn-teacher__task")).toHaveText(step.task ? line(step.task, "de") : learnerColor === "black" ? "Du spielst Schwarz." : "Du spielst Weiß.");
      }
      const count = step.kind === "select" ? step.selectionCount ?? step.targets!.length : 1;
      for (const point of step.targets!.slice(0, count)) await page.getByRole("gridcell").nth(point.y * step.size! + point.x).click();
      await expect(page.getByRole("button", { name: /^Nächsten Zug zeigen/ })).toHaveCount(0);
      if (continuesOwnTurn(step, lesson.steps[index + 1])) {
        await expect(player).toHaveAttribute("data-step-id", lesson.steps[index + 1].id);
        await expect(player).toHaveAttribute("data-mode", "action");
        await expect(player.locator(".learn-player__next")).toBeDisabled();
        await expect(player.locator(".learn-teacher__speech")).toContainText(line(step.success!, "de"));
      } else {
        await expect(player).toHaveAttribute("data-step-id", step.id);
        await expect(player).toHaveAttribute("data-mode", "solved");
        const next = page.getByRole("button", { name: index === lesson.steps.length - 1 ? "Lektion abschließen" : "Weiter", exact: true });
        await expect(next).toBeEnabled();
        await next.click();
      }
    }
    await expect(page.locator(".learn-player")).toHaveCount(0);
    await assertNoOverflow(page);
    expect(errors).toEqual([]);
  });
}

test("commented game can jump, play and pause without stepping through every move", async ({ page }) => {
  await openLesson(page, "s5-commented-game");
  const player = page.locator(".learn-player");
  await expect(player).toHaveAttribute("data-step-id", "replay");
  const stones = page.locator(".interactive-learn-board__point.has-stone");
  await expect(stones).toHaveCount(0);
  await page.getByRole("button", { name: "Nächster Lernmoment", exact: true }).click();
  await expect(stones).toHaveCount(3);
  await page.getByRole("button", { name: "Vorheriger Zug", exact: true }).click();
  await expect(stones).toHaveCount(2);
  await page.getByRole("button", { name: "Abspielen", exact: true }).click();
  await expect(page.getByRole("button", { name: "Pause", exact: true })).toBeVisible();
  await expect(stones).toHaveCount(3);
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  await page.getByRole("button", { name: "Weiter", exact: true }).click();
  await expect(player).toHaveAttribute("data-step-id", "position-check");
  await assertNoOverflow(page);
});

test("the capture game resumes after leaving the lesson and reloading", async ({ page }) => {
  await openLesson(page, "s1-capture-go");
  const stones = page.locator(".interactive-learn-board__point.has-stone");
  await expect(stones).toHaveCount(2);
  await page.getByRole("gridcell").nth(12).click();
  await expect(stones).toHaveCount(4);
  await page.getByRole("button", { name: "Lernpfad", exact: true }).click();
  await page.reload();
  await page.locator("#learn-stage-1 .learn-route-node").filter({
    has: page.getByText("Capture Challenge", { exact: true }),
  }).click();
  await expect(stones).toHaveCount(4);
});
