import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { createTestDb, insertBook, resetDb, USER_ID } from "./helpers/db";

const BOOK = "00000000-0000-0000-0000-0000000000b1";
const as = (pg: PGlite, uid: string) => pg.exec(`reset role; set request.jwt.claim.sub = '${uid}'; set role authenticated;`);
// Pretend the reader's last save was earlier (the updated_at trigger would reset it).
const backdate = (pg: PGlite, ago: string) =>
  pg.exec(`reset role;
    alter table public.reading_positions disable trigger reading_positions_set_updated_at;
    update public.reading_positions set updated_at = now() - interval '${ago}';
    alter table public.reading_positions enable trigger reading_positions_set_updated_at;`);
const admin = (pg: PGlite) => pg.exec("reset role; set role service_role;");

// Migration 0010: reading days, feedback, join requests and Robin's report.
describe("test group tracking", () => {
  let pg: PGlite;
  beforeAll(async () => {
    pg = await createTestDb();
    await resetDb(pg);
    await insertBook(pg, BOOK, "The Stranger");
    await pg.exec(`reset role;
      update auth.users set email = 'reader@example.com' where id = '${USER_ID}';
      insert into public.invites (email, name, invited_by, note) values ('reader@example.com', 'Ada Reader', 'Robin', 'Friends of Nancy');`);
  });

  it("adds reading to the day's total, naming nobody", async () => {
    await as(pg, USER_ID);
    await pg.exec(`insert into public.reading_positions (book_id, cfi, percentage) values ('${BOOK}', 'epubcfi(/6/2)', 0.1)`);
    // Two minutes later, a page on; then a long break before the next.
    await backdate(pg, "2 minutes");
    await as(pg, USER_ID);
    await pg.exec(`update public.reading_positions set cfi = 'epubcfi(/6/4)' where book_id = '${BOOK}'`);
    await backdate(pg, "2 hours");
    await as(pg, USER_ID);
    await pg.exec(`update public.reading_positions set cfi = 'epubcfi(/6/6)' where book_id = '${BOOK}'`);

    await admin(pg);
    const { rows } = await pg.query<Record<string, number>>("select * from public.reading_totals");
    expect(rows).toHaveLength(1);
    expect(Object.keys(rows[0]).sort()).toEqual(["day", "moves", "seconds"]);
    expect(rows[0].moves).toBe(3);
    expect(rows[0].seconds).toBeGreaterThanOrEqual(119);
    expect(rows[0].seconds).toBeLessThan(200); // the two-hour gap isn't reading
  });

  it("doesn't let readers read the totals or the report", async () => {
    await as(pg, USER_ID);
    expect((await pg.query("select * from public.reading_totals")).rows).toHaveLength(0);
    await expect(pg.query("select * from public.reader_report()")).rejects.toThrow();
  });

  it("takes a reader's report but doesn't show reports back", async () => {
    await as(pg, USER_ID);
    await pg.exec(`insert into public.feedback (book_id, body) values ('${BOOK}', 'The page went blank')`);
    expect((await pg.query("select * from public.feedback")).rows).toHaveLength(0);
    await expect(
      pg.exec(`insert into public.feedback (user_id, body) values ('00000000-0000-0000-0000-0000000000ff', 'not me')`),
    ).rejects.toThrow();
  });

  it("keeps join requests from readers", async () => {
    await as(pg, USER_ID);
    expect((await pg.query("select * from public.invite_requests")).rows).toHaveLength(0);
    await admin(pg);
    await pg.exec("insert into public.invite_requests (email, came_through) values ('friend@example.com', 'Jane')");
    expect((await pg.query("select * from public.invite_requests")).rows).toHaveLength(1);
  });

  it("reports each invited reader for Robin, with no reading record", async () => {
    await admin(pg);
    const { rows } = await pg.query<Record<string, unknown>>("select * from public.reader_report() where email = 'reader@example.com'");
    expect(rows[0]).toMatchObject({ name: "Ada Reader", reports: 1 });
    expect(Number(rows[0].books)).toBe(1);
    expect(Object.keys(rows[0])).not.toContain("reading_title");
  });
});
