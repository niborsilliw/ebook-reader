import Link from "next/link";
import { LoginForm } from "./login-form";
import { getStrings } from "@/lib/i18n/server";

export async function generateMetadata() {
  return { title: (await getStrings()).signIn };
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const { next, error } = await searchParams;
  const t = await getStrings();
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 p-4">
      <LoginForm next={next} linkError={error === "link"} />
      <Link href="/privacy" className="text-xs text-muted-foreground underline-offset-4 hover:underline">
        {t.privacy}
      </Link>
    </main>
  );
}
