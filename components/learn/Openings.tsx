"use client";

import { ArrowLeft, ArrowRight, Check, ChevronRight, Lock, RotateCcw } from "lucide-react";
import { useState } from "react";
import { useI18n } from "@/components/i18n/I18nProvider";
import { line } from "@/lib/learn/curriculum";
import { openingCourses } from "@/lib/learn/directThreeThree";
import {
  addOpeningAttempt, emptyOpeningProgress, openingMastery, openingWeight,
  type OpeningAttempt, type OpeningBookmark, type OpeningProgress,
} from "@/lib/learn/openingProgress";
import { openingsCopy, trainingModes, type TrainingMode } from "@/lib/learn/openingsCopy";
import { canResumeOpening, openingBookmark, weakOpeningTasks } from "@/lib/learn/openingSession";
import {
  availableOpeningVariants, createOpeningTree, openingRoles, replayOpening, weightedOpeningChoice,
  type OpeningCourse, type OpeningDrill, type OpeningLesson, type OpeningRole,
} from "@/lib/learn/openings";
import { InteractiveLearnBoard } from "./InteractiveLearnBoard";
import { OpeningPlayer } from "./OpeningPlayer";
import type { useLearnProgress } from "./useLearnProgress";

const trees = new Map(openingCourses.map((course) => [course.id, createOpeningTree(course.variants)]));
const previews = new Map(openingCourses.map((course) => [
  course.id, replayOpening(course, course.variants[0]?.steps.slice(0, 1).map(({ at }) => at) ?? []),
]));
const empty = emptyOpeningProgress();

type Screen = { view: "library" } | { view: "course"; course: string } | { view: "lesson"; course: string; lesson: string } | { view: "training" };
type Round = { course: OpeningCourse; lesson: OpeningLesson; drill?: OpeningDrill; mode: TrainingMode; state: OpeningBookmark };

function isOpen(course: OpeningCourse, lesson: OpeningLesson, progress: OpeningProgress) {
  const index = course.lessons.indexOf(lesson);
  return index === 0 || progress.completed.includes(lesson.id) || progress.completed.includes(course.lessons[index - 1]?.id);
}

function dueCount(course: OpeningCourse, progress: OpeningProgress) {
  return availableOpeningVariants(course, progress.completed).reduce((count, variant) => (
    count + openingRoles.filter((role) => openingMastery(progress, variant.id, role).due).length
  ), 0);
}

export function Openings({ progress, loaded, commit }: ReturnType<typeof useLearnProgress>) {
  const { locale } = useI18n();
  const copy = openingsCopy(locale);
  const [screen, setScreen] = useState<Screen>({ view: "library" });
  const [round, setRound] = useState<Round>();
  const [mode, setMode] = useState<TrainingMode>("mixed");
  const [targetCourse, setTargetCourse] = useState("");
  const [targetLesson, setTargetLesson] = useState("");
  const [targetVariant, setTargetVariant] = useState("");
  const [targetRole, setTargetRole] = useState<OpeningRole | "">("");

  const getProgress = (id: string) => progress.openings?.[id] ?? empty;
  const activeCourse = "course" in screen ? openingCourses.find(({ id }) => id === screen.course) : undefined;
  const trained = openingCourses.filter((course) => availableOpeningVariants(course, getProgress(course.id).completed).length);
  const trainingCourse = trained.find(({ id }) => id === targetCourse) ?? trained[0];
  const trainingProgress = trainingCourse ? getProgress(trainingCourse.id) : empty;
  const unlocked = trainingCourse ? availableOpeningVariants(trainingCourse, trainingProgress.completed) : [];

  function navigate(next: Screen) {
    setScreen(next);
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function save(course: OpeningCourse, update: (current: OpeningProgress) => OpeningProgress) {
    commit((current) => ({
      ...current,
      openings: { ...current.openings, [course.id]: update(current.openings?.[course.id] ?? empty) },
    }));
  }

  function saveLesson(course: OpeningCourse, state: OpeningBookmark, attempt?: OpeningAttempt) {
    save(course, (current) => {
      const next = attempt ? addOpeningAttempt(current, attempt) : current;
      const seen = `${state.lesson}:${state.index}`;
      return {
        ...next, bookmark: state,
        completed: state.phase === "complete" && !next.completed.includes(state.lesson) ? [...next.completed, state.lesson] : next.completed,
        seen: state.phase === "theory" && !next.seen.includes(seen) ? [...next.seen, seen] : next.seen,
      };
    });
  }

  function openLesson(course: OpeningCourse, lesson: OpeningLesson, restart = false) {
    const previous = getProgress(course.id).bookmark;
    const root = trees.get(course.id)!;
    const resume = !restart && previous && previous.phase !== "complete" && canResumeOpening(course, root, lesson, previous);
    if (!resume) {
      const fresh = openingBookmark(lesson);
      saveLesson(course, { ...fresh, at: Math.max(fresh.at, (previous?.at ?? 0) + 1) });
    }
    navigate({ view: "lesson", course: course.id, lesson: lesson.id });
  }

  function resumeLesson(course: OpeningCourse, current: OpeningProgress) {
    const saved = course.lessons.find((lesson) => lesson.id === current.bookmark?.lesson);
    const next = course.lessons.find((lesson) => !current.completed.includes(lesson.id));
    if (saved && current.bookmark?.phase !== "complete" && isOpen(course, saved, current)) return openLesson(course, saved);
    if (next) return openLesson(course, next);
    navigate({ view: "course", course: course.id });
  }

  const pool = unlocked.filter((variant) => mode !== "targeted" ||
    ((!targetLesson || targetLesson === variant.unlockedBy) && (!targetVariant || targetVariant === variant.id)));
  const candidates = openingRoles.filter((role) => mode !== "targeted" || !targetRole || targetRole === role)
    .map((role) => {
      const variants = pool.map((variant) => ({ variant, weight: openingWeight(trainingProgress, variant.id, role, mode) }))
        .filter(({ weight }) => weight > 0);
      return { role, variants, weight: variants.reduce((sum, item) => sum + item.weight, 0) };
    }).filter(({ weight }) => weight > 0);

  function startRound() {
    if (!trainingCourse) return;
    if (mode === "weak") {
      const tasks = weakOpeningTasks(trainingCourse, trainingProgress, pool.map(({ id }) => id));
      const transfer = weightedOpeningChoice([null, ...tasks], (item) => item?.weight ?? 5);
      if (transfer) {
        const { lesson, index } = transfer;
        setRound({ course: trainingCourse, lesson, mode, state: openingBookmark(lesson, "transfer", index) });
        return;
      }
    }
    const selected = weightedOpeningChoice(candidates, ({ weight }) => weight);
    if (!selected) return;
    const focus = weightedOpeningChoice(selected.variants, ({ weight }) => weight)?.variant;
    if (!focus?.unlockedBy) return;
    const setups = trainingCourse.practiceSetups ?? [trainingCourse.defaultSetup];
    const setup = focus.context ?? weightedOpeningChoice(setups, () => 1) ?? trainingCourse.defaultSetup;
    // Prioritize the selected skill in targeted and spaced training. In mixed
    // training the starter stays open and the tree chooses later replies.
    const focused = mode !== "mixed" && (selected.role === "defender" || Boolean(targetVariant));
    const drill: OpeningDrill = {
      variants: focused ? [focus.id] : selected.variants
        .filter(({ variant }) => !variant.context || variant.context === setup).map(({ variant }) => variant.id),
      role: selected.role, mixed: !focused, vary: true, setup,
    };
    const lesson = trainingCourse.lessons.find(({ id }) => id === focus.unlockedBy)!;
    setRound({ course: trainingCourse, lesson, drill, mode, state: openingBookmark(lesson, "independent", 0, undefined, drill) });
  }

  function openTraining() {
    setRound(undefined);
    navigate({ view: "training" });
  }

  if (screen.view === "training" && round) {
    return <div className="content-page learn-experience openings-content">
      <OpeningPlayer key={round.course.id} course={round.course} root={trees.get(round.course.id)!} lesson={round.lesson} state={round.state}
        progress={getProgress(round.course.id)} training={round}
        onUpdate={(state, attempt) => {
          if (attempt) save(round.course, (current) => addOpeningAttempt(current, {
            ...attempt, lesson: attempt.phase === "transfer" ? attempt.lesson
              : round.course.variants.find(({ id }) => id === attempt.variant)?.unlockedBy ?? attempt.lesson,
          }));
          setRound({ ...round, state });
        }}
        onBack={() => setRound(undefined)} onRepeat={() => { if (candidates.length) startRound(); else setRound(undefined); }} />
    </div>;
  }

  if (screen.view === "training" && trainingCourse) {
    return <section className="content-page learn-experience openings-content opening-library">
      <button className="learn-text-button opening-back" onClick={() => navigate({ view: "library" })} type="button"><ArrowLeft aria-hidden="true" size={17} />{copy.back}</button>
      <header className="opening-library-heading"><h1>{copy.training}</h1><p>{copy.due(dueCount(trainingCourse, trainingProgress))}</p></header>
      <fieldset className="opening-training-modes">
        <legend>{copy.chooseMode}</legend>
        {trainingModes.map((item) => <label key={item}>
          <input type="radio" name="opening-training-mode" checked={mode === item} onChange={() => setMode(item)} />{copy.modes[item]}
        </label>)}
      </fieldset>
      {trained.length > 1 ? <label className="opening-filter">{copy.course}
        <select aria-label={copy.course} value={trainingCourse.id} onChange={(event) => { setTargetCourse(event.target.value); setTargetLesson(""); setTargetVariant(""); }}>
          {trained.map((item) => <option key={item.id} value={item.id}>{line(item.title, locale)}</option>)}
        </select>
      </label> : null}
      {mode === "targeted" ? <div className="opening-training-filters">
        <label className="opening-filter">{copy.lessons}
          <select aria-label={copy.lessons} value={targetLesson} onChange={(event) => { setTargetLesson(event.target.value); setTargetVariant(""); }}>
            <option value="">{copy.allLessons}</option>
            {trainingCourse.lessons.filter(({ id }) => unlocked.some(({ unlockedBy }) => id === unlockedBy))
              .map((item) => <option key={item.id} value={item.id}>{line(item.title, locale)}</option>)}
          </select>
        </label>
        <label className="opening-filter">{copy.variant}
          <select aria-label={copy.variant} value={targetVariant} onChange={(event) => setTargetVariant(event.target.value)}>
            <option value="">{copy.allVariants}</option>
            {unlocked.filter(({ unlockedBy }) => !targetLesson || targetLesson === unlockedBy)
              .map((item) => <option key={item.id} value={item.id}>{line(item.title, locale)}</option>)}
          </select>
        </label>
        <label className="opening-filter">{copy.chooseRole}
          <select aria-label={copy.chooseRole} value={targetRole} onChange={(event) => setTargetRole(event.target.value as OpeningRole | "")}>
            <option value="">{copy.bothRoles}</option>
            {openingRoles.map((role) => <option key={role} value={role}>{copy.roles[role]}</option>)}
          </select>
        </label>
      </div> : null}
      <div className="opening-actions">
        <button className="button button--primary" disabled={!candidates.length} onClick={startRound} type="button">
          {copy.startTraining}<ArrowRight aria-hidden="true" size={17} />
        </button>
      </div>
      {!candidates.length ? <p role="status">{mode === "review" ? copy.noDue : copy.noMatch}</p> : null}
    </section>;
  }

  if (activeCourse && screen.view === "lesson") {
    const lesson = activeCourse.lessons.find(({ id }) => id === screen.lesson);
    const current = getProgress(activeCourse.id);
    const state = current.bookmark;
    const root = trees.get(activeCourse.id)!;
    if (lesson && state && canResumeOpening(activeCourse, root, lesson, state)) {
      const next = activeCourse.lessons[activeCourse.lessons.indexOf(lesson) + 1];
      return <div className="content-page learn-experience openings-content">
        <OpeningPlayer key={lesson.id} course={activeCourse} root={root} lesson={lesson} state={state} progress={current}
          onUpdate={(value, attempt) => saveLesson(activeCourse, value, attempt)}
          onBack={() => navigate({ view: "course", course: activeCourse.id })}
          onRepeat={() => openLesson(activeCourse, lesson, true)} onNext={next ? () => openLesson(activeCourse, next) : undefined} />
      </div>;
    }
  }

  if (activeCourse) {
    const current = getProgress(activeCourse.id);
    const completed = activeCourse.lessons.filter(({ id }) => current.completed.includes(id)).length;
    return <section className="content-page learn-experience openings-content opening-library">
      <button className="learn-text-button opening-back" onClick={() => navigate({ view: "library" })} type="button">
        <ArrowLeft aria-hidden="true" size={17} />{copy.back}
      </button>
      <header className="opening-library-heading"><h1>{line(activeCourse.title, locale)}</h1>
        <p>{copy.count(completed, activeCourse.lessons.length)}</p>
      </header>
      <ol className="opening-lesson-list">
        {activeCourse.lessons.map((lesson) => {
          const finished = current.completed.includes(lesson.id);
          const allowed = isOpen(activeCourse, lesson, current);
          return <li key={lesson.id}>
            <button className="opening-lesson-link" disabled={!loaded || !allowed} onClick={() => openLesson(activeCourse, lesson)} type="button">
              {finished ? <Check aria-label={copy.finished} size={18} role="img" />
                : allowed ? <ChevronRight aria-label={copy.unlocked} size={18} role="img" />
                  : <Lock aria-label={copy.locked} size={17} role="img" />}
              <span>{line(lesson.title, locale)}</span>
            </button>
          </li>;
        })}
      </ol>
      <details className="opening-references">
        <summary>{copy.sources}</summary>
        <ul>{Object.values(activeCourse.sources).map((source) => (
          <li key={source.url}><a href={source.url} target="_blank" rel="noreferrer">{source.title}</a></li>
        ))}</ul>
      </details>
    </section>;
  }

  return <section aria-busy={!loaded} className="content-page learn-experience openings-content opening-library">
    <header className="opening-library-heading"><h1>{copy.openings}</h1></header>
    {[...new Set(openingCourses.map(({ type }) => type))].map((type) => {
      const courses = openingCourses.filter((course) => course.type === type);
      return <section className="opening-type" key={type}>
        <h2>{type}</h2>
        {[...new Set(courses.map(({ category }) => category))].map((category) => <section className="opening-category" key={category}>
          <h3>{category}</h3>
          {courses.filter((course) => course.category === category).map((course) => {
            const current = getProgress(course.id);
            const completed = course.lessons.filter(({ id }) => current.completed.includes(id)).length;
            const skills = availableOpeningVariants(course, current.completed)
              .flatMap(({ id }) => openingRoles.map((role) => openingMastery(current, id, role).level));
            const label = completed === course.lessons.length ? copy.revisit : current.bookmark || completed ? copy.resume : copy.start;
            return <article className="opening-course" key={course.id}>
              <div aria-hidden="true" className="opening-preview">
                <InteractiveLearnBoard board={previews.get(course.id)!.board} lastMove={previews.get(course.id)!.moves.at(-1)?.position}
                  locale={locale} decorative showStarPoints showZoom={false} />
              </div>
              <div className="opening-course-copy">
                <h4>{line(course.title, locale)}</h4>
                <p>{line(course.description, locale)}</p>
                <p className="opening-meta">{course.size}×{course.size} · {line(course.difficulty, locale)}</p>
                <div className="opening-progress">
                  <span>{copy.count(completed, course.lessons.length)}</span>
                  <progress aria-label={copy.lessons} max={course.lessons.length} value={completed} />
                </div>
                {skills.length ? <div className="opening-progress">
                  <span>{copy.mastery}</span>
                  <progress aria-label={copy.mastery} max={skills.length * 5} value={skills.reduce((sum, level) => sum + level, 0)} />
                </div> : null}
                <div className="opening-actions">
                  <button className="button button--primary" disabled={!loaded} onClick={() => resumeLesson(course, current)} type="button">
                    {label}<ArrowRight aria-hidden="true" size={17} />
                  </button>
                  {label !== copy.revisit ? <button className="learn-text-button" onClick={() => navigate({ view: "course", course: course.id })} type="button">{copy.lessons}</button> : null}
                </div>
              </div>
            </article>;
          })}
        </section>)}
      </section>;
    })}
    {trained.length ? <div className="opening-training-entry">
      <button className="button button--secondary" onClick={openTraining} type="button"><RotateCcw aria-hidden="true" size={17} />{copy.training}</button>
      <span>{copy.due(trained.reduce((total, course) => total + dueCount(course, getProgress(course.id)), 0))}</span>
    </div> : null}
  </section>;
}
