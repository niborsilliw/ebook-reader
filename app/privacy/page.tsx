import Link from "next/link";
import { getStrings } from "@/lib/i18n/server";

export async function generateMetadata() {
  return { title: (await getStrings()).privacyNote.title };
}

// Public: linked from the sign-in page, so anyone can read it before handing over an email.
export default async function PrivacyPage() {
  const t = await getStrings();
  const note = t.privacyNote;
  return (
    <main className="mx-auto max-w-prose px-5 py-10 leading-relaxed">
      <Link href="/library" className="font-semibold">
        Nancy
      </Link>
      <h1 className="mt-8 text-2xl">{note.title}</h1>
      {note.sections.map((s) => (
        <section key={s.h} className="mt-6">
          <h2 className="font-semibold">{s.h}</h2>
          <p className="mt-1">{s.p}</p>
        </section>
      ))}
      <p className="mt-8 text-sm text-muted-foreground">{note.updated}</p>
    </main>
  );
}
