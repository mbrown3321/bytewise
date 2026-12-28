import { useSyncExternalStore } from "react";
import {
  CODE_LANGUAGES,
  type CodeLanguage,
  isCodeLanguage,
} from "@/lib/content/code-languages";
import { savePreferredLanguage } from "@/lib/profile/actions";
import { fetchPreferredLanguage } from "@/lib/profile/client";
import { saveAsPageReader } from "@/lib/profile/reader";

// The reader's code language, shared by every <CodeTabs> on the page.
//
// localStorage holds the choice, and other browser tabs follow through the
// `storage` event. For signed-in readers the profile
// (profiles.preferred_language) is the source of truth: it's loaded when code
// tabs mount and copied into localStorage, and a new choice is saved to both.
// The local copy lets the next page apply the choice right at hydration
// instead of waiting for the profile.

export const STORAGE_KEY = "bytewise:code-language";

/** What the server renders, before the browser's choice is known. */
export const DEFAULT_CODE_LANGUAGE: CodeLanguage = CODE_LANGUAGES[0];

const listeners = new Set<() => void>();
// The choice that couldn't be saved, when localStorage is blocked or full.
let unsaved: CodeLanguage | undefined;
// Bumped on every choice, so a profile load that finishes after the reader
// picked a tab doesn't overwrite it.
let choiceCount = 0;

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

/** Applies a choice on this device without saving it to the profile. */
export function applyCodeLanguage(language: CodeLanguage) {
  choiceCount++;
  try {
    localStorage.setItem(STORAGE_KEY, language);
    unsaved = undefined;
  } catch {
    // Remember it for this page only.
    unsaved = language;
  }
  for (const listener of listeners) listener();
}

// The last choice that still has to reach the profile: saving, or failed.
// While one is outstanding, the profile is older than the local choice.
let pendingSave: Promise<void> | undefined;
let failedSave: CodeLanguage | undefined;

let saveCount = 0;

function saveToProfile(language: CodeLanguage) {
  failedSave = undefined;
  // Only the latest save may record its outcome.
  const id = ++saveCount;
  pendingSave = (async () => {
    try {
      await saveAsPageReader((readerId) =>
        savePreferredLanguage(language, readerId),
      );
    } catch (error) {
      if (id === saveCount) failedSave = language;
      console.error("Couldn't save the preferred code language", error);
    } finally {
      if (id === saveCount) pendingSave = undefined;
    }
  })();
}

async function loadFromProfile() {
  const before = choiceCount;
  await pendingSave;
  // Retry a failed save instead of letting the older profile value win.
  if (failedSave) return saveToProfile(failedSave);
  try {
    const language = await fetchPreferredLanguage();
    if (language && choiceCount === before && language !== getSnapshot()) {
      applyCodeLanguage(language);
    }
  } catch (error) {
    // Keep the local choice.
    console.error("Couldn't load the preferred code language", error);
  }
}

function subscribe(listener: () => void) {
  // Load once each time code tabs appear, such as on every lesson page, so a
  // sign-in or a change on another device is picked up.
  if (listeners.size === 0) void loadFromProfile();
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

/** The reader picked a language: apply it and save it to their profile. */
export function setCodeLanguage(language: CodeLanguage) {
  applyCodeLanguage(language);
  saveToProfile(language);
}

/**
 * The reader's code language. Server rendering and hydration use the
 * default, then the stored choice applies, so the markup always matches.
 */
export function useCodeLanguage() {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
