const LAUNCHED_KEY = "nancy-launched";

/**
 * Opening Nancy fresh goes straight back to the book being read, at its page,
 * like picking up a book. "Fresh" means a new tab or app launch: session
 * storage is empty then, and is marked from the first visit on, so coming
 * back to the library from a book in the same session stays in the library.
 *
 * An inline script, not an effect: it runs while the page is still being
 * parsed, so the library never shows before the jump. It runs only on a full
 * page load; returning to the library inside the app is a client navigation.
 */
export function resumeScript(bookId: string | null) {
  const go = bookId
    ? `document.documentElement.style.visibility="hidden";location.replace(${JSON.stringify(`/read/${encodeURIComponent(bookId)}`)});`
    : "";
  return `try{if(sessionStorage.getItem("${LAUNCHED_KEY}")===null){sessionStorage.setItem("${LAUNCHED_KEY}","1");${go}}}catch(e){}`;
}

export function ResumeReading({ bookId }: { bookId: string | null }) {
  return <script dangerouslySetInnerHTML={{ __html: resumeScript(bookId) }} />;
}
