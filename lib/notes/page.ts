// The Notes page: one free page of writing per book. It saves itself, so it
// has to be careful: writing that hasn't reached the database is kept on this
// device, and two devices writing at once must never lose a word.

/** What the database holds, as last seen here. `at` is null before the first save. */
export type NotesPage = { body: string; at: string | null };

/** Both versions of a page that changed in two places since `base`. */
export function mergeNotes(base: string, mine: string, theirs: string): string {
  // One contains the other, such as when a save landed but its reply was lost.
  if (!theirs || mine.startsWith(theirs)) return mine;
  if (!mine || theirs.startsWith(mine)) return theirs;
  // Usually both only added to the end: keep what they share once.
  const added = mine.startsWith(base) ? mine.slice(base.length) : mine;
  return `${theirs.trimEnd()}\n\n${added.trimStart()}`;
}

/** Writing not yet saved, with the version it was written on. */
export type UnsavedNotes = { text: string; base: NotesPage };

export const UNSAVED_NOTES_PREFIX = "nancy:notes:";

/** False if this browser won't keep it. */
export function keepUnsaved(bookId: string, unsaved: UnsavedNotes): boolean {
  try {
    localStorage.setItem(UNSAVED_NOTES_PREFIX + bookId, JSON.stringify(unsaved));
    return true;
  } catch {
    return false;
  }
}

export function loadUnsaved(bookId: string): UnsavedNotes | null {
  try {
    return JSON.parse(localStorage.getItem(UNSAVED_NOTES_PREFIX + bookId) ?? "null");
  } catch {
    return null;
  }
}

export function dropUnsaved(bookId: string) {
  try {
    localStorage.removeItem(UNSAVED_NOTES_PREFIX + bookId);
  } catch {
    // storage blocked: nothing was kept
  }
}
