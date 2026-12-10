import { getSessionUserId } from "./client";

// Who this page belongs to: who was signed in when it loaded or, if nobody
// was, whoever first saves from it, so a draft written before logging in is
// kept. Module state, so it lasts as long as the document.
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

/** A new document drops everything the last reader left on the page. */
function reload() {
  location.reload();
}

/**
 * The first call records who the page loaded for. Later calls reload the page
 * if another reader is signed in now. Being signed out only reloads with
 * `reloadIfSignedOut`, for a page the browser brings back after Log out: a
 * session that expires while the reader is away mustn't lose their draft,
 * and the next person to sign in still gets a reload.
 */
export async function checkReader(reloadIfSignedOut = false): Promise<void> {
  if (!loading) return load();
  await loading;
  if (reader === undefined) return;
  // Offline with an expired session: keep the page, and any draft on it.
  const id = await getSessionUserId().catch(() => reader);
  if (id !== reader && (id !== undefined || reloadIfSignedOut)) reload();
}

/**
 * Call before saving anything from the page for the signed-in reader. False
 * when signed out, or when another reader has taken over the page, which then
 * reloads. Throws if the session can't be checked (offline).
 */
export async function confirmReader(): Promise<boolean> {
  await load();
  const id = await getSessionUserId();
  if (id === undefined) return false;
  if (reader !== undefined && id !== reader) {
    reload();
    return false;
  }
  reader = id;
  return true;
}

/** For tests: start over, as if the page had just loaded. */
export function resetReader() {
  reader = undefined;
  loading = undefined;
}
