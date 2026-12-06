"use client";

import { useId, useRef, type KeyboardEvent, type ReactNode } from "react";
import { flushSync } from "react-dom";
import {
  CODE_LANGUAGE_LABELS,
  type CodeLanguage,
} from "@/lib/content/code-languages";
import { setCodeLanguage, useCodeLanguage } from "./code-language";
import { RunnablePanel } from "./runnable-panel";

export type CodePanelData = {
  language: CodeLanguage;
  /** The program's source. */
  code: string;
  /** The highlighted program. */
  program: ReactNode;
  /** Highlighted expected output blocks. */
  outputs: ReactNode[];
};

/** Tabs for one code example. Author them with <CodeTabs> in MDX instead. */
export function CodeTabsClient({
  panels,
  typeAlong = false,
}: {
  panels: CodePanelData[];
  typeAlong?: boolean;
}) {
  const id = useId();
  const selected = useCodeLanguage();
  const rootRef = useRef<HTMLDivElement>(null);
  const tabId = (language: CodeLanguage) => `${id}-tab-${language}`;
  const panelId = (language: CodeLanguage) => `${id}-panel-${language}`;

  function select(language: CodeLanguage) {
    if (language === selected) return;
    // Every block on the page switches, and blocks above this one may change
    // height. Keep this block where it is on screen.
    const before = rootRef.current?.getBoundingClientRect().top;
    flushSync(() => setCodeLanguage(language));
    const after = rootRef.current?.getBoundingClientRect().top;
    if (before !== undefined && after !== undefined) {
      // Instant, or smooth scrolling (globals.css) would animate the jump.
      window.scrollBy({ top: after - before, behavior: "instant" });
    }
  }

  // WAI-ARIA tabs with automatic activation: arrows, Home, and End move
  // focus and select.
  function handleKeyDown(event: KeyboardEvent, index: number) {
    const last = panels.length - 1;
    const next = {
      ArrowRight: index === last ? 0 : index + 1,
      ArrowLeft: index === 0 ? last : index - 1,
      Home: 0,
      End: last,
    }[event.key];
    // Leave browser shortcuts such as Alt+Left (Back) alone.
    if (next === undefined || event.altKey || event.ctrlKey || event.metaKey) {
      return;
    }
    event.preventDefault();
    const { language } = panels[next];
    select(language);
    document.getElementById(tabId(language))?.focus();
  }

  return (
    <div ref={rootRef} className="not-prose my-6">
      <div
        role="tablist"
        aria-label="Code language"
        className="mb-2 flex gap-1"
      >
        {panels.map(({ language }, index) => {
          const isSelected = language === selected;
          return (
            <button
              key={language}
              type="button"
              role="tab"
              id={tabId(language)}
              aria-selected={isSelected}
              aria-controls={panelId(language)}
              tabIndex={isSelected ? 0 : -1}
              onClick={() => select(language)}
              onKeyDown={(event) => handleKeyDown(event, index)}
              className="rounded-md px-3 py-1 text-sm font-medium text-muted transition-colors hover:text-foreground aria-selected:bg-accent-soft aria-selected:text-accent"
            >
              {CODE_LANGUAGE_LABELS[language]}
            </button>
          );
        })}
      </div>
      {panels.map((panel) => (
        <div
          key={panel.language}
          role="tabpanel"
          id={panelId(panel.language)}
          aria-labelledby={tabId(panel.language)}
          // Hidden, not unmounted, so each language keeps its edits.
          hidden={panel.language !== selected}
          className="flex flex-col gap-3"
        >
          <RunnablePanel {...panel} typeAlong={typeAlong} />
        </div>
      ))}
    </div>
  );
}
