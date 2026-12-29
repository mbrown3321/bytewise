"use client";

import { useEffect } from "react";
import { recordReader } from "@/lib/profile/reader";

/**
 * Records whose page this is. checkReader() doesn't claim a page that loaded
 * signed out for whoever logs in, so this does once the page shows something
 * of theirs, and it can then be reloaded when they're gone. The signed-in
 * header renders this on every page.
 */
export function RecordReader({ readerId }: { readerId: string }) {
  useEffect(() => recordReader(readerId), [readerId]);
  return null;
}

/**
 * The `readerId` field of a form rendered for a signed-in reader. Its server
 * action refuses the form if someone else is signed in by then. Records the
 * reader too: the header may be older than the form.
 */
export function ReaderField({ readerId }: { readerId: string }) {
  return (
    <>
      <RecordReader readerId={readerId} />
      <input type="hidden" name="readerId" value={readerId} />
    </>
  );
}
