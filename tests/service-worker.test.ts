// public/sw.js, run as a browser would run it, with the network switched on
// and off: does Nancy open, and keep its books, without a connection?
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { beforeEach, describe, expect, it } from "vitest";

const ORIGIN = "https://nancyreader.com";
const STORAGE = "https://abc.supabase.co/storage/v1/object/sign/books/u1/b1.epub";

// A minimal Cache Storage, keyed by URL.
class FakeCache {
  store = new Map<string, Response>();
  async match(key: string) {
    return this.store.get(key)?.clone();
  }
  async put(key: string, res: Response) {
    this.store.set(key, res);
  }
}

let caches: Map<string, FakeCache>;
let online: boolean;
let served: Map<string, () => Response>;
let handlers: Record<string, (e: unknown) => void>;

function page(body: string, init: { redirected?: boolean } = {}) {
  const res = new Response(body, { headers: { "content-type": "text/html" } });
  Object.defineProperty(res, "type", { value: "basic" });
  Object.defineProperty(res, "redirected", { value: !!init.redirected });
  return res;
}

beforeEach(() => {
  caches = new Map();
  online = true;
  served = new Map();
  handlers = {};
  const self = {
    location: new URL(ORIGIN),
    addEventListener: (type: string, fn: (e: unknown) => void) => (handlers[type] = fn),
    skipWaiting: () => {},
    clients: { claim: async () => {} },
  };
  runInNewContext(readFileSync("public/sw.js", "utf8"), {
    self,
    caches: {
      open: async (name: string) => caches.get(name) ?? (caches.set(name, new FakeCache()), caches.get(name)!),
      keys: async () => [...caches.keys()],
      delete: async (name: string) => caches.delete(name),
    },
    fetch: async (req: Request | string) => {
      if (!online) throw new TypeError("Failed to fetch");
      const url = typeof req === "string" ? req : req.url;
      const make = served.get(url.split("?")[0]);
      if (!make) return new Response("not found", { status: 404 });
      return make();
    },
    URL,
    Response,
    Promise,
    setTimeout,
    JSON,
  });
});

// What the worker answers for a request, or undefined if it lets it through.
async function request(url: string, init: { navigate?: boolean; headers?: Record<string, string> } = {}) {
  let answer: Promise<Response> | undefined;
  const req = { url, method: "GET", mode: init.navigate ? "navigate" : "cors", headers: new Headers(init.headers) };
  handlers.fetch({ request: req, respondWith: (p: Promise<Response>) => (answer = p) });
  return answer;
}
async function message(data: object) {
  let done: Promise<unknown> = Promise.resolve();
  handlers.message({ data, waitUntil: (p: Promise<unknown>) => (done = p) });
  await done;
}

describe("Nancy's service worker", () => {
  it("opens a book page that was read before, after a refresh with no connection", async () => {
    served.set(`${ORIGIN}/read/b1`, () => page("<p>The Stranger</p>"));
    expect(await (await request(`${ORIGIN}/read/b1`, { navigate: true }))!.text()).toBe("<p>The Stranger</p>");
    online = false;
    const res = (await request(`${ORIGIN}/read/b1`, { navigate: true }))!;
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("<p>The Stranger</p>");
  });

  it("keeps a page reached by tapping a link, when the reader asks it to", async () => {
    served.set(`${ORIGIN}/read/b2`, () => page("<p>Ulysses</p>"));
    await message({ type: "keep-page", url: "/read/b2" });
    online = false;
    expect(await (await request(`${ORIGIN}/read/b2`, { navigate: true }))!.text()).toBe("<p>Ulysses</p>");
  });

  it("keeps the book file by its path, whatever signature the page carries next time", async () => {
    served.set(STORAGE, () => new Response("EPUB-BYTES"));
    await (await request(`${STORAGE}?token=one`))!.text();
    online = false;
    expect(await (await request(`${STORAGE}?token=two`))!.text()).toBe("EPUB-BYTES");
  });

  it("says plainly when a book was never opened on this device", async () => {
    online = false;
    const res = (await request(`${ORIGIN}/read/never`, { navigate: true }))!;
    expect(res.status).toBe(503);
    expect(await res.text()).toContain("hasn’t been opened on this device yet");
  });

  it("doesn't keep a page that sent the reader to sign in", async () => {
    served.set(`${ORIGIN}/library`, () => page("<p>Sign in</p>", { redirected: true }));
    await request(`${ORIGIN}/library`, { navigate: true });
    online = false;
    expect((await request(`${ORIGIN}/library`, { navigate: true }))!.status).toBe(503);
  });

  it("forgets everything on sign-out", async () => {
    served.set(`${ORIGIN}/read/b1`, () => page("<p>The Stranger</p>"));
    await request(`${ORIGIN}/read/b1`, { navigate: true });
    await message({ type: "forget-all" });
    online = false;
    expect((await request(`${ORIGIN}/read/b1`, { navigate: true }))!.status).toBe(503);
  });

  it("leaves the companion, React data and other sites to the network", async () => {
    expect(await request(`${ORIGIN}/read/b1?_rsc=x`, { headers: { RSC: "1" } })).toBeUndefined();
    expect(await request(`${ORIGIN}/api/chat`)).toBeUndefined();
    expect(await request(`https://example.com/`)).toBeUndefined();
  });
});
