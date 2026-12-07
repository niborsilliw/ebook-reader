// The reader's place in each book, kept on this device as well as in the
// database. Offline, saves to the database fail, and a page opened from the
// offline copy carries the position from when it was kept; this is what puts
// the reader back where they actually were. Back online, the next page turn
// saves it to the database as usual.

const key = (bookId: string) => `nancy:pos:${bookId}`;

type Kept = { cfi: string; at: string };

export function keepPosition(bookId: string, cfi: string) {
  try {
    localStorage.setItem(key(bookId), JSON.stringify({ cfi, at: new Date().toISOString() } satisfies Kept));
  } catch {
    // storage full or blocked: the database copy still stands
  }
}

/**
 * Where to open: the place kept on this device if it is newer than the one
 * the page was given (the database's, as of when the page was made).
 */
export function startPosition(bookId: string, cfi: string | null, at: string | null): string | null {
  let kept: Kept | null = null;
  try {
    kept = JSON.parse(localStorage.getItem(key(bookId)) ?? "null");
  } catch {
    return cfi;
  }
  if (!kept?.cfi || !kept.at) return cfi;
  if (!cfi || !at || Date.parse(kept.at) > Date.parse(at)) return kept.cfi;
  return cfi;
}
