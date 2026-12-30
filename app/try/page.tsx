import { notFound } from "next/navigation";
import { TryReader } from "./try-reader";

export const metadata = { title: "Trial", robots: { index: false } };
export const dynamic = "force-dynamic";

/** A sample book to try the reader with, no sign-in and no database. Previews only. */
export default function TryPage() {
  if (process.env.VERCEL_ENV === "production") notFound();
  return <TryReader />;
}
