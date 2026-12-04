import { useSyncExternalStore } from "react";
import {
  CODE_LANGUAGES,
  isCodeLanguage,
  type CodeLanguage,
} from "@/lib/content/code-languages";

// The reader's code language, shared by every <CodeTabs> on the page and
// remembered in localStorage. Other browser tabs follow through the
// `storage` event. Saving it to the profile comes later (M3).

export const STORAGE_KEY = "bytewise:code-language";

/** What the server renders, before the browser's choice is known. */
export const DEFAULT_CODE_LANGUAGE: CodeLanguage = CODE_LANGUAGES[0];

const listeners = new Set<() => void>();
// The choice that couldn't be saved, when localStorage is blocked or full.
let unsaved: CodeLanguage | undefined;

function getSnapshot(): CodeLanguage {
  if (unsaved) return unsaved;
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return isCodeLanguage(stored) ? stored : DEFAULT_CODE_LANGUAGE;
  } catch {
    return DEFAULT_CODE_LANGUAGE;
  }
}

const getServerSnapshot = () => DEFAULT_CODE_LANGUAGE;

function subscribe(listener: () => void) {
  const onStorage = (event: StorageEvent) => {
    // A null key means another tab cleared storage.
    if (event.key === STORAGE_KEY || event.key === null) {
      // Another tab saved a choice, so storage works again.
      unsaved = undefined;
      listener();
    }
  };
  listeners.add(listener);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function setCodeLanguage(language: CodeLanguage) {
  try {
    localStorage.setItem(STORAGE_KEY, language);
    unsaved = undefined;
  } catch {
    // Remember it for this page only.
    unsaved = language;
  }
  for (const listener of listeners) listener();
}

/**
 * The reader's code language. Server rendering and hydration use the
 * default, then the stored choice applies, so the markup always matches.
 */
export function useCodeLanguage() {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
