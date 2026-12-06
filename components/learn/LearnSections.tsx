"use client";

import { Activity, lazy, Suspense, useId, useRef, useState, type KeyboardEvent } from "react";
import { useI18n } from "@/components/i18n/I18nProvider";
import { useAuth } from "@/components/auth/AuthProvider";
import { learnUiCopy } from "@/lib/learn/curriculum";
import { openingsCopy } from "@/lib/learn/openingsCopy";
import { LearningGuide } from "./LearningGuide";
import { useLearnProgress } from "./useLearnProgress";

const Openings = lazy(async () => ({ default: (await import("./Openings")).Openings }));

export function LearnSections({ mobile = false }: { mobile?: boolean }) {
  const { locale } = useI18n();
  const { user } = useAuth();
  const [openings, setOpenings] = useState(false);
  const id = useId();
  const tabs = useRef<Array<HTMLButtonElement | null>>([]);
  const progress = useLearnProgress();
  const copy = openingsCopy(locale);

  function selectSection(next: boolean) {
    if (mobile && openings !== next) window.scrollTo({ top: 0, behavior: "instant" });
    setOpenings(next);
  }

  function handleTabKeys(event: KeyboardEvent<HTMLButtonElement>) {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const next = event.key === "Home" ? false : event.key === "End" ? true : !openings;
    selectSection(next);
    tabs.current[Number(next)]?.focus();
  }

  return <>
    <div className="learn-section-nav">
      <div aria-label={learnUiCopy(locale).learn} className="learn-section-tabs" role="tablist">
        {[copy.path, copy.openings].map((label, index) => (
          <button key={index} type="button" id={`${id}-${index}`} aria-controls={`${id}-panel-${index}`}
            className="learn-section-tab" role="tab" aria-selected={Number(openings) === index}
            tabIndex={Number(openings) === index ? 0 : -1} ref={(node) => { tabs.current[index] = node; }}
            onClick={() => selectSection(Boolean(index))} onKeyDown={handleTabKeys}>{label}</button>
        ))}
      </div>
    </div>
    <div id={`${id}-panel-0`} role="tabpanel" aria-labelledby={`${id}-0`} hidden={openings}>
      <Activity mode={openings ? "hidden" : "visible"}><LearningGuide {...progress} /></Activity>
    </div>
    <div id={`${id}-panel-1`} role="tabpanel" aria-labelledby={`${id}-1`} hidden={!openings}>
      {openings ? <Suspense fallback={<div aria-busy="true" />}>
        <Openings key={user?.id ?? "guest"} {...progress} />
      </Suspense> : null}
    </div>
  </>;
}
