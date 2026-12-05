import Link from "next/link";
import { getStrings } from "@/lib/i18n/server";
import { Button } from "@/components/ui/button";
import { signOut } from "../actions";
import { isAdmin } from "@/lib/admin/access";

export default async function LibraryLayout({ children }: { children: React.ReactNode }) {
  const t = await getStrings();
  const admin = await isAdmin();
  return (
    <>
      {/* Pinned, so Sign out stays in reach on a phone, where the shelf is a
          long two-column scroll (and coming back from a book restores it). */}
      <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center justify-between gap-4 border-b bg-background/95 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/80">
        <Link href="/library" className="font-semibold">
          Nancy
        </Link>
        <div className="flex items-center gap-4">
          {admin && (
            <Link href="/admin" className="text-xs text-muted-foreground underline-offset-4 hover:underline">
              Readers
            </Link>
          )}
          <Link href="/privacy" className="text-xs text-muted-foreground underline-offset-4 hover:underline">
            {t.privacy}
          </Link>
          <form action={signOut}>
            <Button variant="outline" type="submit" className="h-9 px-3">
              {t.signOut}
            </Button>
          </form>
        </div>
      </header>
      <div className="flex-1">{children}</div>
    </>
  );
}
