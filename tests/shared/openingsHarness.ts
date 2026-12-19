import { expect, test, type Page } from "@playwright/test";
import { directThreeThree as course } from "../../lib/learn/directThreeThree";
import type { OpeningBookmark, OpeningProgress } from "../../lib/learn/openingProgress";
import { createOpeningTree, displayPoint, drillEdges, replayOpening, type OpeningLesson } from "../../lib/learn/openings";
import { emptyLearnProgress, mergeLearnProgress, parseLearnProgress, type LearnProgress } from "../../lib/learn/progress";
import { assertNoOverflow, installHarness } from "./boardDesignHarness";

const root = createOpeningTree(course.variants);
const name = (page: Page, text: string) => page.getByRole("button", { name: text, exact: true });
const player = (page: Page) => page.locator(".opening-player");

function cell(page: Page, at: string, orientation: OpeningBookmark["orientation"]) {
  const point = displayPoint(course, at, orientation);
  return player(page).locator(`[aria-rowindex="${point.y + 1}"] [aria-colindex="${point.x + 1}"]`);
}

async function localProgress(page: Page): Promise<OpeningProgress | null> {
  return page.evaluate((id) => {
    const key = Object.keys(localStorage).find((entry) => entry.startsWith("gostone.learn.path.v1:") && !entry.endsWith(":guest"));
    return key ? JSON.parse(localStorage.getItem(key)!).openings?.[id] ?? null : null;
  }, course.id);
}

async function serverProgress(page: Page): Promise<OpeningProgress | undefined> {
  const data = await page.evaluate(async () => {
    const response = await fetch("/api/learn/progress");
    if (!response.ok) throw new Error(`Opening progress returned ${response.status}`);
    return response.json() as Promise<{ progress: LearnProgress | null }>;
  });
  return data.progress?.openings?.[course.id];
}

async function finishLesson(page: Page, lesson: OpeningLesson, startingTheory = 0) {
  for (let index = startingTheory; index < lesson.theory.length; index++) {
    await expect(player(page)).toHaveAttribute("data-opening-index", String(index));
    if (lesson.theory[index].path?.length) await expect(player(page).locator(".interactive-learn-board__point.is-last")).toHaveCount(1);
    if (index + 1 < lesson.theory.length) await name(page, "Nächster Schritt").click();
    else await name(page, "Praxis starten").click();
  }
  for (const phase of ["guided", "independent"] as const) {
    for (const [index, drill] of lesson[phase].entries()) {
      await expect(player(page)).toHaveAttribute("data-opening-phase", phase);
      await expect(player(page)).toHaveAttribute("data-opening-index", String(index));
      await expect(player(page).locator(".opening-turn")).toHaveAttribute("data-opening-role", drill.role);
      const done = name(page, "Weiter");
      while (!(await done.isVisible())) {
        await expect.poll(async () => await done.isVisible() || await player(page).locator('[role="gridcell"][aria-disabled="false"]').count() > 0).toBe(true);
        if (await done.isVisible()) break;
        const state = (await localProgress(page))!.bookmark!;
        const edge = drillEdges(course, root, drill, state.path)[0];
        expect(edge).toBeDefined();
        await cell(page, edge.step.at, state.orientation).click();
      }
      await done.click();
    }
  }
  for (const [index, task] of lesson.transfer.entries()) {
    await expect(player(page)).toHaveAttribute("data-opening-phase", "transfer");
    await expect(player(page)).toHaveAttribute("data-opening-index", String(index));
    await expect(player(page).locator(".learn-teacher__speech")).toContainText(task.prompt.de);
    const state = (await localProgress(page))!.bookmark!;
    const answer = task.answers.at(-1)!;
    await cell(page, answer.at, state.orientation).click();
    await expect(player(page).locator(".learn-teacher__speech")).toContainText(answer.comment.de);
    if (task.mark) await expect(cell(page, answer.at, state.orientation)).toHaveAttribute("aria-selected", "true");
    else if (task.variant === "double-hane") {
      const goal = replayOpening(course, [...(task.path ?? []), ...(answer.continuation ?? [answer.at])], task.setup);
      const captured = goal.moves.at(-1)?.captured.length ?? 0;
      expect(captured).toBeGreaterThan(0);
      await expect(player(page).locator(".interactive-learn-board__point.has-stone")).toHaveCount(
        goal.board.flat().filter(Boolean).length,
      );
    }
    await name(page, index + 1 === lesson.transfer.length ? "Lektion abschließen" : "Weiter").click();
  }
  await expect(player(page)).toHaveAttribute("data-opening-phase", "complete");
  await expect(player(page).locator(".learn-teacher__speech")).toContainText(lesson.goal.de);
}

export function registerOpeningsTests(authenticate?: (page: Page, baseURL: string | undefined) => Promise<void>) {
  const mobile = !authenticate;
  test("opening course teaches, branches, resumes and unlocks training", async ({ page, baseURL }, info) => {
    test.setTimeout(210_000);
    if (mobile) {
      await installHarness(page);
      let saved = emptyLearnProgress();
      await page.route("**/api/learn/progress", async (route) => {
        if (route.request().method() === "PUT") saved = mergeLearnProgress(saved, parseLearnProgress(route.request().postDataJSON().progress));
        await route.fulfill({ json: { ok: true, progress: saved } });
      });
    } else await authenticate(page, baseURL);
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const openings = page.getByRole("tab", { name: "Eröffnungen", exact: true });
    const path = page.getByRole("tab", { name: "Lernpfad", exact: true });
    const open = async () => {
      await page.goto("/de/learn");
      if (mobile) await expect(page.locator(".mobile-splash")).toHaveAttribute("aria-hidden", "true");
      await expect(path).toHaveAttribute("aria-selected", "true");
      await openings.click();
    };
    await open();
    await expect(page.getByRole("heading", { name: "Direkte 3-3-Invasion", exact: true })).toBeVisible();
    await name(page, "Lektionen").click();
    await expect(page.getByRole("button", { name: /Die kurze Grundform/ })).toBeDisabled();
    await name(page, "Zu den Eröffnungen").click();
    await path.click();
    await expect(page.locator(".learn-route-node").first()).toBeVisible();
    await page.evaluate(() => window.scrollTo({ top: 740, behavior: "instant" }));
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(80);
    const header = mobile ? null : await page.locator(".web-navigation").boundingBox();
    const headerBottom = header ? header.y + header.height : 0;
    const tabTop = await page.locator(".learn-section-nav").evaluate(nav => nav.getBoundingClientRect().top);
    expect(tabTop).toBeGreaterThanOrEqual(headerBottom - 1);
    expect(tabTop).toBeLessThanOrEqual(headerBottom + 1);
    await expect(page.locator(".learn-section-nav")).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    await path.press("ArrowRight");
    await expect(openings).toHaveAttribute("aria-selected", "true");
    await expect(name(page, "Joseki-Training")).toHaveCount(0);
    await name(page, "Kurs beginnen").click();
    const stones = player(page).locator(".interactive-learn-board__point.has-stone");
    await expect(stones).toHaveCount(1);
    await expect(player(page).locator(".learn-teacher__avatar")).toBeVisible();
    await expect(player(page).locator(".interactive-learn-board__arrows line")).toHaveCount(2);
    const initialViewport = page.viewportSize()!;
    if (initialViewport.width > 760) await page.setViewportSize({ width: 1366, height: 768 });
    const board = player(page).locator(".interactive-learn-board");
    const tabs = page.locator(".learn-section-tabs");
    await expect(board).toBeInViewport({ ratio: 1 });
    await expect(name(page, "Nächster Schritt")).toBeInViewport({ ratio: 1 });
    expect((await board.boundingBox())!.y).toBeGreaterThan((await tabs.boundingBox())!.y + (await tabs.boundingBox())!.height);
    if (initialViewport.width > 760) await page.setViewportSize(initialViewport);
    await name(page, "Nächster Schritt").click();
    await expect(stones).toHaveCount(2);
    await name(page, "Vorheriger Schritt").click();
    await expect(stones).toHaveCount(1);
    await name(page, "Nächster Schritt").click();
    await expect.poll(async () => (await serverProgress(page))?.bookmark?.index).toBe(1);

    // A second device has no local progress and must recover the journal from the account.
    await page.evaluate(() => {
      for (const key of Object.keys(localStorage)) if (key.startsWith("gostone.learn.path.v1:")) localStorage.removeItem(key);
    });
    await open();
    await name(page, "Kurs fortsetzen").click();
    await expect(player(page)).toHaveAttribute("data-opening-index", "1");
    await expect(stones).toHaveCount(2);
    await assertNoOverflow(page);
    await page.screenshot({ path: info.outputPath("opening-theory-light.png"), animations: "disabled" });
    const theme = mobile ? "data-mobile-theme" : "data-theme";
    const palette = await page.locator("html").evaluate((element) => getComputedStyle(element).getPropertyValue("--color-canvas"));
    await page.locator("html").evaluate((element, attribute) => element.setAttribute(attribute, "dark"), theme);
    await expect.poll(() => page.locator("html").evaluate((element) => getComputedStyle(element).getPropertyValue("--color-canvas"))).not.toBe(palette);
    await assertNoOverflow(page);
    await page.screenshot({ path: info.outputPath("opening-theory-dark.png"), animations: "disabled" });
    const viewport = page.viewportSize();
    if (viewport?.width === 390) {
      await page.setViewportSize({ width: 320, height: 720 });
      await assertNoOverflow(page);
      const next = name(page, "Nächster Schritt");
      await expect(next).toBeInViewport({ ratio: 1 });
      if (mobile) {
        const action = (await next.boundingBox())!;
        const dock = (await page.locator(".mobile-tab-bar").boundingBox())!;
        expect(action.y + action.height).toBeLessThanOrEqual(dock.y);
      }
      await page.screenshot({ path: info.outputPath("opening-theory-320.png"), animations: "disabled" });
      await page.setViewportSize(viewport);
    }

    // Inspect a deliberately unknown reply and all four opt-in hint levels.
    await name(page, "Nächster Schritt").click();
    await name(page, "Nächster Schritt").click();
    await name(page, "Praxis starten").click();
    const guided = (await localProgress(page))!.bookmark!;
    await cell(page, "A19", guided.orientation).click();
    await expect(player(page).locator(".learn-teacher__speech")).toContainText("Diese Fortsetzung ist hier nicht abgedeckt");
    await name(page, "Hinweis").click();
    for (let level = 1; level < 4; level++) {
      await expect(player(page).locator(".interactive-learn-board__point.is-emphasis")).toHaveCount(0);
      await name(page, `Hinweis ${level} von 4`).click();
    }
    await expect(cell(page, "C17", guided.orientation)).toHaveClass(/is-emphasis/);
    await cell(page, "C17", guided.orientation).click();
    await name(page, "Weiter").click();
    const independent = (await localProgress(page))!.bookmark!;
    await expect(name(page, "Hinweis")).toHaveCount(0);
    await cell(page, "C17", independent.orientation).click();
    await name(page, "Weiter").click();
    const transfer = (await localProgress(page))!.bookmark!;
    await cell(page, "T1", transfer.orientation).click();
    await cell(page, "C18", transfer.orientation).click();
    await name(page, "Lektion abschließen").click();
    await expect(player(page)).toHaveAttribute("data-opening-phase", "complete");
    await expect(player(page)).toContainText("Fehlversuche 2 · Hinweise 4");
    await name(page, "Nächste Lektion").click();

    // The full browser flow covers all five phases and both roles for every lesson.
    for (const lesson of course.lessons.slice(1)) {
      await finishLesson(page, lesson);
      if (lesson !== course.lessons.at(-1)) await name(page, "Nächste Lektion").click();
    }
    await expect.poll(async () => (await serverProgress(page))?.completed.length).toBe(course.lessons.length);
    const state = (await serverProgress(page))!;
    expect(state.attempts.some((attempt) => attempt.role === "defender" && attempt.phase === "transfer")).toBe(true);
    expect(state.attempts.some((attempt) => attempt.role === "invader" && attempt.phase === "independent")).toBe(true);
    await name(page, "Zur Kursübersicht").click();
    await name(page, "Zu den Eröffnungen").click();
    await name(page, "Joseki-Training").click();
    await expect(page.getByRole("radio", { name: "Gemischt", exact: true })).toBeChecked();
    await page.getByRole("radio", { name: "Schwachstellen", exact: true }).check();
    await expect(name(page, "Training starten")).toBeEnabled();
    const trainingView = { rotation: 3, mirror: false, swap: false };
    await page.evaluate(() => { Math.random = () => 0.83; });
    await name(page, "Training starten").click();
    await expect(player(page)).toHaveAttribute("data-opening-phase", "transfer");
    await expect(player(page).locator(".learn-teacher__speech")).toContainText(course.lessons[0].transfer[0].prompt.de);
    await cell(page, "C18", trainingView).click();
    await name(page, "Weiter").click();
    await expect(player(page)).toContainText("Runde abgeschlossen");
    await name(page, "Joseki-Training").click();
    await page.getByRole("radio", { name: "Wiederholung", exact: true }).check();
    await expect(name(page, "Training starten")).toBeEnabled();
    await page.getByRole("radio", { name: "Gezielt", exact: true }).check();
    await page.getByLabel("Lektionen", { exact: true }).selectOption("main-line");
    await page.getByLabel("Variante", { exact: true }).selectOption("straight-extension");
    await page.getByLabel("Rolle", { exact: true }).selectOption("defender");
    await name(page, "Training starten").click();
    await expect(player(page).locator(".opening-turn")).toHaveAttribute("data-opening-role", "defender");
    await expect(player(page)).toContainText("Gerade Verlängerung");
    await expect(cell(page, "C17", trainingView)).toHaveClass(/has-stone/);
    await cell(page, "C16", trainingView).click();
    await expect(cell(page, "D17", trainingView)).toHaveClass(/has-stone/);
    await cell(page, "E16", trainingView).click();
    await name(page, "Weiter").click();
    await expect(player(page)).toContainText("Runde abgeschlossen");
    await expect.poll(async () => (await serverProgress(page))?.attempts.some((attempt) =>
      attempt.phase === "training" && attempt.variant === "straight-extension" && attempt.role === "defender")).toBe(true);
    await assertNoOverflow(page);
    expect(errors).toEqual([]);
  });
}
