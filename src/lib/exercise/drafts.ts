import {
  CODE_LANGUAGES,
  type CodeLanguage,
} from "@/lib/content/code-languages";
import { getSessionUserId } from "@/lib/profile/client";

// Exercise code written while signed out, kept in sessionStorage so it lasts
// as long as the tab. localStorage would show it to the next person on a
// shared computer. A signed-in reader's code is saved on every Check instead.
//
// Once someone signs in, the tab's drafts are theirs: if anyone else, or
// nobody, is signed in later, the drafts are deleted. The tab may only find
// out then, since logging out in another tab can't reach this one's storage.

const PREFIX = "bytewise:draft:";
const OWNER_KEY = "bytewise:drafts-owner";

export type DraftItem = {
  lessonId: string;
  exerciseId: string;
  language: CodeLanguage;
};

const keyOf = ({ lessonId, exerciseId, language }: DraftItem) =>
  `${PREFIX}${lessonId}/${exerciseId}/${language}`;

// Whether anyone has been signed in since the page loaded; undefined before
// the first sync. It stays true once they're signed out: their code may still
// be on the page, and mustn't become a draft for the next person to log in.
let hadReader: boolean | undefined;

/** Reads or writes sessionStorage; undefined if it's blocked or full. */
function withStorage<T>(work: (storage: Storage) => T): T | undefined {
  try {
    return work(sessionStorage);
  } catch {
    return undefined;
  }
}

/** Deletes every draft in this tab. */
export function clearDrafts() {
  withStorage((storage) => {
    for (const key of Object.keys(storage)) {
      if (key.startsWith(PREFIX)) storage.removeItem(key);
    }
    storage.removeItem(OWNER_KEY);
  });
}

/**
 * Gives the tab's drafts to the signed-in reader, or deletes them if they're
 * someone else's. Resolves to false, with nothing changed, if the session
 * can't be checked (offline).
 */
export async function syncDrafts(): Promise<boolean> {
  let id: string | undefined;
  try {
    id = await getSessionUserId();
  } catch {
    return false;
  }
  hadReader ||= id !== undefined;
  withStorage((storage) => {
    const owner = storage.getItem(OWNER_KEY);
    if (owner !== null && owner !== id) clearDrafts();
    if (id) storage.setItem(OWNER_KEY, id);
  });
  return true;
}

/** The drafts of an exercise that the current reader may see, per language. */
export async function loadDrafts(
  lessonId: string,
  exerciseId: string,
): Promise<Partial<Record<CodeLanguage, string>>> {
  if (!(await syncDrafts())) return {};
  return Object.fromEntries(
    CODE_LANGUAGES.map((language) => [
      language,
      readDraft({ lessonId, exerciseId, language }),
    ]),
  );
}

function readDraft(item: DraftItem): string | undefined {
  return withStorage((storage) => storage.getItem(keyOf(item))) ?? undefined;
}

/**
 * Keeps the reader's code if they're signed out, unless it's just the starter.
 * Signed in, it only updates a draft from before they logged in, whatever the
 * text, so that undoing a Reset doesn't lose it.
 */
export function keepDraft(item: DraftItem, text: string, starter: string) {
  if (hadReader === undefined) return;
  if (hadReader && readDraft(item) === undefined) return;
  if (!hadReader && text === starter) return removeDraft(item);
  withStorage((storage) => storage.setItem(keyOf(item), text));
}

/** Deletes a draft; given `text`, only if that's still what it holds. */
export function removeDraft(item: DraftItem, text?: string) {
  if (text !== undefined && readDraft(item) !== text) return;
  withStorage((storage) => storage.removeItem(keyOf(item)));
}

/** For tests: start over, as if the page had just loaded. */
export function resetDrafts() {
  hadReader = undefined;
}
