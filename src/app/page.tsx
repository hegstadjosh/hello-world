import Link from "next/link";
import { feedSort, getFeed, humansVsAi, topCaptionToday } from "@/lib/feed";
import { createClient } from "@/lib/supabase/server";
import { todaysTheme } from "@/lib/themes";
import { FeedSection } from "./feed-section";

export const dynamic = "force-dynamic";

export default async function Home({ searchParams }: { searchParams: Promise<{ sort?: string | string[] }> }) {
  const sort = feedSort((await searchParams).sort);
  const configured = process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const supabase = configured ? await createClient() : null;
  const user = supabase ? (await supabase.auth.getUser()).data.user : null;
  const feed = supabase ? await getFeed(supabase, user?.id ?? null) : { items: [], status: "error" as const };
  const theme = todaysTheme();
  const top = topCaptionToday(feed.items);
  const score = humansVsAi(feed.items);
  return (
    <main className="mx-auto w-full max-w-5xl px-6 py-14 sm:px-10 sm:py-24">
      <header className="mb-12 border-b border-stone-300 pb-10">
        <nav className="mb-8 flex flex-wrap gap-6 text-sm font-medium">
          {user ? <><Link href="/create" className="text-orange-800 underline underline-offset-4">Caption a photo</Link><Link href="/members">Members’ lounge</Link><Link href="/profile">Your profile</Link></>
            : <Link href="/login" className="text-orange-800 underline underline-offset-4">Sign in with Google</Link>}
        </nav>
        <h1 className="max-w-2xl text-5xl font-semibold tracking-tight sm:text-7xl">Campus, captioned.</h1>
        <p className="mt-6 max-w-xl text-lg leading-relaxed text-stone-600">Post a photo from your week and the AI writes three captions. Think you’re funnier? Add yours. Everyone votes without knowing who wrote what.</p>
      </header>

      <section className="mb-10 flex flex-col gap-5 rounded-2xl bg-stone-900 p-8 text-white sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-semibold uppercase tracking-widest text-orange-300">Today’s theme</p>
          <h2 className="mt-2 text-3xl font-semibold tracking-tight">{theme}</h2>
          <p className="mt-2 text-stone-300">A new theme every morning. Snap something that fits.</p>
        </div>
        <Link href={user ? "/create" : "/login"} className="shrink-0 self-start rounded-full bg-white px-6 py-3 font-medium text-stone-900 sm:self-center">{user ? "Caption a photo" : "Sign in to post and vote"}</Link>
      </section>

      <section className={`mb-10 grid gap-6 ${top ? "sm:grid-cols-2" : ""}`}>
        <div className="rounded-2xl border border-stone-200 bg-white p-7">
          <p className="text-sm font-semibold uppercase tracking-widest text-orange-800">Humans vs. AI · last 7 days</p>
          <p className="mt-3 text-4xl font-semibold tabular-nums tracking-tight">
            <span className="text-teal-700">{score.humans}</span><span className="mx-3 text-stone-300">–</span>{score.ai}
          </p>
          <p className="mt-2 text-sm text-stone-600">{score.humans + score.ai === 0
            ? "No photo has a winner yet this week. Vote, or add a caption of your own."
            : "Photos won by a person’s caption, then by the AI’s. Add your own captions to help the humans."}</p>
        </div>
        {top && <div className="rounded-2xl border-2 border-orange-700 bg-white p-7">
          <p className="text-sm font-semibold uppercase tracking-widest text-orange-800">Today’s top caption</p>
          <p className="mt-3 text-2xl font-semibold leading-snug tracking-tight">“{top.caption.body}”</p>
          <a href={`#g-${top.item.id}`} className="mt-3 inline-block text-sm text-stone-600 underline underline-offset-4">+{top.caption.upvotes - top.caption.downvotes} · {top.caption.byHuman ? "written by a person" : "written by AI"} · see the photo</a>
        </div>}
      </section>

      <FeedSection initialItems={feed.items} initialSort={sort} status={feed.status} signedIn={!!user} />

      <footer className="mt-12 text-sm text-stone-500">Made by Josh · The Humor Project · <Link href="/privacy" className="underline">Privacy</Link></footer>
    </main>
  );
}
