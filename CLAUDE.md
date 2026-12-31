# CLAUDE.md

An EPUB reader with an AI reading companion (Next.js 15, React 19, Supabase, epub.js, Mistral). `HANDOFF.md` is the full architecture and design document; read it before larger changes. This file holds the points that are easy to get wrong.

## Commands

```bash
npm run dev        # local server (needs .env.local, see .env.example)
npm test           # vitest: unit, component (jsdom) and database (PGlite) tests
npm run typecheck
npm run lint
```

Every push to `main` deploys to production (Vercel).

## Shipping

Robin works only from the Claude chat; Claude does the implementation and pushes. Before every push, run `npm test`, `npm run typecheck` and `npm run lint` (about a minute together) and fix anything that fails. Small, low-risk fixes go straight to `main`. Larger changes (data, auth, the chapter sandbox, the service worker, anything touching many files) go on a branch with a pull request so Robin can check the Vercel preview first.

## Reader layout

- `components/reader/reader-shell.tsx`: the reader screen. It owns the drawers, the keyboard shortcuts and the text size.
- `components/reader/epub-viewer.tsx`: the epub.js rendition. It sets the theme rules, the chapter content hooks, page turns, and position save and sync.
- `components/reader/summon-controls.tsx`: the drawer buttons.
- `lib/reader/*`: helpers that run on each chapter document: `content-security.ts` (CSP lockdown, a spine hook), `fonts.ts`, `image-pages.ts`, `scrollbars.ts`, `tap-select.ts`, `text-size.ts`.

## Drawer triggers

The drawers slide over the page, so it never re-paginates. Contents and library are on the left; notes and the assistant are on the right. They open from:

1. **A corner button** (`SummonControls`). The left button shows Penguin-banded books (`BooksIcon`); the right one shows speech bubbles (`DialogueIcon`). Each is always rendered but faint while reading. It comes up to full strength for 4 s when a book opens, when the mouse enters its corner zone, or for 3.5 s after a tap on the page (`revealToken`). The buttons are hidden while a drawer is open.
2. **A swipe in from the edge**, on touch screens only (`onEdgeSwipe` in the viewer).
3. **The keyboard**: ⌘/ (Ctrl+/) toggles the assistant and ⌘⇧H toggles the notes (`readerShortcut`). When the book has focus, key presses arrive from its iframe through `onFrameKeyDown`.

There are no edge hover zones and no mid-edge tabs; both were removed. Pages turn with the arrow keys, with invisible margin buttons (`PageButton`), or with touch swipes.

## Explore further

There is one path from a selected passage: Ask. Under each of the companion's answers, "Explore further" takes the passage, the question and the answer to the reader's own AI (`components/assistant/explore-further.tsx`, `lib/reader/explore.ts`, `explore` in `reader-shell.tsx`): the share menu on a phone, copy plus a list of AIs on a computer. ChatGPT, Claude and Mistral open with the text in the message box, unsent (`filledLink`; the addresses are undocumented, and ChatGPT's `?q=` sends by itself when signed out, so use `?prompt=`); for the others, and for text too long for an address, the reader is told to paste before leaving. The passage's place waits on this device only (`nancy:explore:<bookId>`, three days, cleared on sign-out) as a faint pencil tick; one note can be pasted back (`components/notes/bring-back.tsx`) and is saved as a highlight with colour `pencil`, drawn as a tick in the margin (epub.js `mark`, styled in `app/globals.css`). Nothing tells the server that a passage was taken. One line (`exploreIntro`) introduces it under the latest answer until it is used on that device (`nancy:explored`). New tools follow the same rule: nothing new on the page itself, one line to explain it, one new tool at a time. When LCP-protected books arrive, their text must not go out this way.

## Offline

`public/sw.js` (registered by `components/offline-keeper.tsx`, production only) keeps the library, every book opened on the device and the app's own files, so reading works without a connection and survives a refresh. Pages come from the network first and fall back to the kept copy. The place in each book is also kept on the device (`lib/reader/local-position.ts`). Without a connection the assistant says it's offline and saves fail with a "you're offline" reason (`lib/data/offline-safe.ts`). Signing out (landing on `/login`) clears what's kept. Bump `VERSION` in `sw.js` to drop every kept copy; to switch it off entirely, replace `sw.js` with one that calls `self.registration.unregister()`. Tests: `tests/service-worker.test.ts`.

## Do not

- **Never put `overflow: hidden` on the chapter's `html` or `body`**, whether in the epub.js theme or in any CSS injected into the iframe. It clips epub.js's column layout, so every page after the first comes up blank. Scrollbars are hidden visually instead: `scrollbar-width: none` and `::-webkit-scrollbar` rules, in `lib/reader/scrollbars.ts` (inside the chapter) and `app/globals.css` (the page and `.epub-container`). Overflow-hidden on the app's own wrapper `div`s is fine.
- Don't put `::-webkit-scrollbar` or other browser-specific selectors in `rendition.themes.default`. epub.js inserts theme rules with `insertRule`, which throws on a selector the browser doesn't know (Firefox) and stops the rest of the theme being applied. Inject a `<style>` element from a content hook instead.
- Don't change the iframe sandbox or the order of the content hooks without re-testing on a real iPhone or iPad (see HANDOFF.md, "Chapter sandbox (CSP)").
- Don't leave `console.log` debugging in client code. `console.warn` and `console.error` for real failures are fine.
