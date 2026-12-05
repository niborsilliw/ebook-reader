import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { createTestDb, insertBook, resetDb, USER_ID } from "./helpers/db";

const BOOK = "00000000-0000-0000-0000-0000000000b1";
const as = (pg: PGlite, uid: string) => pg.exec(`reset role; set request.jwt.claim.sub = '${uid}'; set role authenticated;`);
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

  it("records a reading day when the reader moves through the book", async () => {
    await as(pg, USER_ID);
    await pg.exec(`insert into public.reading_positions (book_id, cfi, percentage) values ('${BOOK}', 'epubcfi(/6/2)', 0.1)`);
    // Two minutes later, a page on; then a long break before the next.
    await pg.exec("reset role; update public.reading_days set last_at = now() - interval '2 minutes'");
    await as(pg, USER_ID);
    await pg.exec(`update public.reading_positions set cfi = 'epubcfi(/6/4)', percentage = 0.2 where book_id = '${BOOK}'`);
    await pg.exec("reset role; update public.reading_days set last_at = now() - interval '2 hours'");
    await as(pg, USER_ID);
    await pg.exec(`update public.reading_positions set cfi = 'epubcfi(/6/6)', percentage = 0.3 where book_id = '${BOOK}'`);

    await admin(pg);
    const { rows } = await pg.query<{ moves: number; seconds: number }>("select moves, seconds from public.reading_days");
    expect(rows).toHaveLength(1);
    expect(rows[0].moves).toBe(3);
    expect(rows[0].seconds).toBeGreaterThanOrEqual(119);
    expect(rows[0].seconds).toBeLessThan(200); // the two-hour gap isn't reading
  });

  it("doesn't let readers read reading days or the report", async () => {
    await as(pg, USER_ID);
    expect((await pg.query("select * from public.reading_days")).rows).toHaveLength(0);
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

  it("reports each invited reader for Robin", async () => {
    await admin(pg);
    const { rows } = await pg.query<Record<string, unknown>>("select * from public.reader_report() where email = 'reader@example.com'");
    expect(rows[0]).toMatchObject({
      name: "Ada Reader",
      reading_title: "The Stranger",
      days_read: 1,
      days_read_7: 1,
      reports: 1,
    });
    expect(Number(rows[0].books)).toBe(1);
    expect(rows[0].reading_percentage).toBeCloseTo(0.3);
  });
});
