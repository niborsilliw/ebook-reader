"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

const LAUNCHED_KEY = "nancy-launched";

/**
 * Opening Nancy fresh goes straight back to the book being read, at its page,
 * like picking up a book. "Fresh" means a new tab or app launch: session
 * storage is empty then, and is set from the first visit on, so coming back
 * to the library from a book in the same session stays in the library.
 */
export function ResumeReading({ bookId }: { bookId: string | null }) {
  const router = useRouter();
  useEffect(() => {
    let fresh = false;
    try {
      fresh = sessionStorage.getItem(LAUNCHED_KEY) === null;
      sessionStorage.setItem(LAUNCHED_KEY, "1");
    } catch {
      return; // no session storage (private mode quirks): just show the library
    }
    if (fresh && bookId) router.replace(`/read/${bookId}`);
  }, [bookId, router]);
  return null;
}
