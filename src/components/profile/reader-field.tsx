"use client";

import { useEffect } from "react";
import { recordReader } from "@/lib/profile/reader";

/**
 * The `readerId` field of a form rendered for a signed-in reader. Its server
 * action refuses the form if someone else is signed in by then. Also records
 * whose page this is, since after logging in on this page only the server
 * knows; checkReader() can then reload it after a refusal.
 */
export function ReaderField({ readerId }: { readerId: string }) {
  useEffect(() => recordReader(readerId), [readerId]);
  return <input type="hidden" name="readerId" value={readerId} />;
}
