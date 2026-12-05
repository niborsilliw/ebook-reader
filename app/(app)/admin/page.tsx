import Link from "next/link";
import { requireAdmin } from "@/lib/admin/access";
import { createAdminClient } from "@/lib/supabase/admin";
import { aiCost, duration, inviteMessage, mailLink, whatsappLink } from "@/lib/admin/people";
import { decline, invitePeople, letIn } from "./actions";

export const metadata = { title: "Readers" };
export const dynamic = "force-dynamic";

// Robin's page: who has Nancy, who's asking, how they read, what they report.
// Only Robin sees it (requireAdmin), so it's in English and isn't in strings.ts.

const day = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Europe/London" }) : null;
const usd = (n: number) => `$${n < 10 ? n.toFixed(2) : n.toFixed(0)}`;
const WEEK = 7 * 24 * 60 * 60 * 1000;

export default async function AdminPage() {
  await requireAdmin();
  const db = createAdminClient();
  const [report, requests, feedback, users] = await Promise.all([
    db.rpc("reader_report"),
    db.from("invite_requests").select("*").is("declined_at", null).order("created_at", { ascending: false }),
    db.from("feedback").select("body, created_at, user_id, book_id").order("created_at", { ascending: false }).limit(50),
    db.auth.admin.listUsers({ perPage: 1000 }),
  ]);
  if (report.error) throw new Error(report.error.message);
  const readers = report.data ?? [];
  const invited = new Set(readers.map((r) => r.email));
  const asking = (requests.data ?? []).filter((r) => !invited.has(r.email));

  const emailById = new Map((users.data?.users ?? []).map((u) => [u.id, u.email?.toLowerCase() ?? ""]));
  const nameByEmail = new Map(readers.map((r) => [r.email, r.name ?? r.email]));
  const bookIds = [...new Set((feedback.data ?? []).flatMap((f) => (f.book_id ? [f.book_id] : [])))];
  const titles = new Map<string, string | null>();
  if (bookIds.length) {
    const { data } = await db.from("books").select("id, title").in("id", bookIds);
    for (const b of data ?? []) titles.set(b.id, b.title);
  }

  const now = Date.now();
  const lastSeen = (r: (typeof readers)[number]) =>
    Math.max(Date.parse(r.last_read_at ?? "") || 0, Date.parse(r.last_sign_in_at ?? "") || 0);
  const sorted = [...readers].sort((a, b) => lastSeen(b) - lastSeen(a));
  const signedUp = readers.filter((r) => r.signed_up_at).length;
  const readThisWeek = readers.filter((r) => Number(r.days_read_7) > 0 || now - (Date.parse(r.last_read_at ?? "") || 0) < WEEK).length;
  const questionsWeek = readers.reduce((n, r) => n + Number(r.questions_7), 0);
  const totalCost = readers.reduce((n, r) => n + aiCost(r), 0);

  return (
    <main className="mx-auto max-w-2xl px-4 py-6 text-[15px] leading-relaxed">
      <Link href="/library" className="text-sm text-muted-foreground">
        ← Library
      </Link>
      <h1 className="mt-4 text-2xl">Readers</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        {readers.length} invited · {signedUp} signed up · {readThisWeek} reading this week · {questionsWeek} questions this
        week · AI so far {usd(totalCost)}
      </p>

      {asking.length > 0 && (
        <section className="mt-8">
          <h2 className="text-lg">Asking to join</h2>
          <ul className="mt-2 divide-y border-y">
            {asking.map((r) => (
              <li key={r.email} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div>
                  <div>{r.email}</div>
                  <div className="text-sm text-muted-foreground">
                    {r.came_through ? `Through ${r.came_through}` : "Didn't say who sent them"} · {day(r.created_at)}
                  </div>
                </div>
                <div className="flex gap-2">
                  <form action={letIn.bind(null, r.email)}>
                    <button className="rounded-md border border-foreground px-3 py-1 text-sm">Let in</button>
                  </form>
                  <form action={decline.bind(null, r.email)}>
                    <button className="rounded-md border px-3 py-1 text-sm text-muted-foreground">Not now</button>
                  </form>
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-muted-foreground">Let in sends them a sign-in link from Nancy at once.</p>
        </section>
      )}

      <section className="mt-8">
        <h2 className="text-lg">Invite</h2>
        <form action={invitePeople} className="mt-2 grid gap-3">
          <textarea
            name="people"
            rows={4}
            required
            placeholder={"One per line, name and email:\nAda Lovelace, ada@example.org"}
            className="w-full rounded-md border bg-transparent p-2 text-sm"
          />
          <div className="flex flex-wrap gap-2">
            <input
              name="came_through"
              placeholder="Came through (e.g. Jane Barrett)"
              className="min-w-0 flex-1 rounded-md border bg-transparent px-2 py-1 text-sm"
            />
            <select name="lang" defaultValue="en" className="rounded-md border bg-transparent px-2 py-1 text-sm">
              <option value="en">English</option>
              <option value="es">Castellano</option>
              <option value="ca">Català</option>
            </select>
            <button className="rounded-md border border-foreground px-3 py-1 text-sm">Add</button>
          </div>
          <p className="text-xs text-muted-foreground">
            This lets them in. Nancy sends nothing: send each the note below by WhatsApp or email.
          </p>
        </form>
      </section>

      <section className="mt-8">
        <h2 className="text-lg">Who has it</h2>
        <ul className="mt-2 divide-y border-y">
          {sorted.map((r) => {
            const note = inviteMessage(r.lang, r.name, r.email);
            const cost = aiCost(r);
            return (
              <li key={r.email} className="py-3">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <span>{r.name ?? r.email}</span>
                  <span className="text-xs text-muted-foreground">
                    {r.invited_by ? `through ${r.invited_by} · ` : ""}invited {day(r.invited_at)}
                  </span>
                </div>
                {r.name && <div className="text-xs text-muted-foreground">{r.email}</div>}
                {!r.signed_up_at ? (
                  <div className="mt-1 text-sm">
                    <span className="text-muted-foreground">Not signed in yet · </span>
                    <a href={whatsappLink(note)} className="underline underline-offset-4">
                      WhatsApp
                    </a>
                    {" · "}
                    <a href={mailLink(r.email, note)} className="underline underline-offset-4">
                      Email
                    </a>
                  </div>
                ) : (
                  <div className="mt-1 text-sm text-muted-foreground">
                    {r.reading_title ? (
                      <>
                        <span className="text-foreground italic">{r.reading_title}</span>
                        {r.reading_percentage != null && `, ${Math.round(r.reading_percentage * 100)}%`}
                        {" · "}
                      </>
                    ) : (
                      "No book open yet · "
                    )}
                    {Number(r.days_read) > 0 &&
                      `${r.days_read} ${Number(r.days_read) === 1 ? "day" : "days"} reading, ${duration(r.seconds_read)}` +
                        (Number(r.days_read_7) ? ` (${r.days_read_7} this week)` : "") +
                        " · "}
                    {Number(r.books)} {Number(r.books) === 1 ? "book" : "books"} · {Number(r.questions)} questions
                    {Number(r.questions_7) > 0 && ` (${r.questions_7} this week)`}
                    {cost >= 0.01 && ` · ${usd(cost)}`}
                    {Number(r.reports) > 0 && ` · ${r.reports} ${Number(r.reports) === 1 ? "report" : "reports"}`}
                    {" · last seen "}
                    {day(new Date(lastSeen(r)).toISOString())}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        <p className="mt-2 text-xs text-muted-foreground">
          Reading days and time are counted from 5 December 2026. Time counts page turns less than five minutes apart.
        </p>
      </section>

      <section className="mt-8 mb-12">
        <h2 className="text-lg">Reported problems</h2>
        {(feedback.data ?? []).length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">None yet.</p>
        ) : (
          <ul className="mt-2 divide-y border-y">
            {(feedback.data ?? []).map((f) => {
              const email = emailById.get(f.user_id) ?? "";
              const title = f.book_id ? titles.get(f.book_id) : null;
              return (
                <li key={f.created_at + f.user_id} className="py-3">
                  <div className="text-xs text-muted-foreground">
                    {nameByEmail.get(email) ?? email} · {day(f.created_at)}
                    {title && (
                      <>
                        {" · "}
                        <span className="italic">{title}</span>
                      </>
                    )}
                  </div>
                  <p className="mt-1 whitespace-pre-wrap">{f.body}</p>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </main>
  );
}
