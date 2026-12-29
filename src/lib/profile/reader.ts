import { clearDrafts } from "@/lib/exercise/drafts";
import { getSessionUserId } from "./client";

// Who this page belongs to: who was signed in when it loaded or, if nobody
// was, whoever first saves from it or has the signed-in header or a form
// rendered for them, so a draft written before logging in is kept.
// Module state, so it lasts as long as the document.
let reader: string | undefined;
// The first session lookup, which records who the page loaded for. Cleared
// if it fails (offline), so the next check records them instead.
let loading: Promise<void> | undefined;

function load(): Promise<void> {
  loading ??= getSessionUserId().then(
    (id) => {
      reader ??= id;
    },
    () => {
      loading = undefined;
    },
  );
  return loading;
}

/** Records that the server rendered this page for `readerId`, if it's unknown. */
export function recordReader(readerId: string) {
  reader ??= readerId;
}

/**
 * The first call records who the page loaded for. Later calls reload the page
 * if another reader is signed in now. Being signed out only reloads with
 * `reloadIfSignedOut`, for a page the browser brings back after Log out: a
 * session that expires while the reader is away mustn't lose their draft,
 * and the next person to sign in still gets a reload.
 */
export async function checkReader(reloadIfSignedOut = false): Promise<void> {
  // A save may have recorded them after the first lookup failed.
  if (!loading && reader === undefined) return load();
  await loading;
  if (reader === undefined) return;
  // Offline with an expired session: keep the page, and any draft on it.
  const id = await getSessionUserId().catch(() => reader);
  if (id !== reader && (id !== undefined || reloadIfSignedOut)) {
    // A new document drops everything the last reader left on the page. Signed
    // out, any drafts in this tab are from someone who came after them.
    if (id !== undefined) clearDrafts();
    location.reload();
  }
}

/**
 * Saves something from the page for the reader it belongs to. A page that
 * loaded signed out becomes the signed-in reader's; undefined, with nothing
 * saved, if there isn't one. `save` sends `readerId` to a server action, which
 * saves nothing if someone else is signed in by then; the page then reloads.
 * Throws if the session can't be checked (offline), or `save` does.
 */
export async function saveAsPageReader<T extends { saved: boolean }>(
  save: (readerId: string) => Promise<T>,
): Promise<T | undefined> {
  await load();
  const id = reader ?? (await getSessionUserId());
  // Another save may have claimed the page during the lookup.
  reader ??= id;
  if (!reader) return undefined;
  const result = await save(reader);
  // It may have been refused for another reason, so check.
  if (!result.saved) await checkReader();
  return result;
}

/** For tests: start over, as if the page had just loaded. */
export function resetReader() {
  reader = undefined;
  loading = undefined;
}
