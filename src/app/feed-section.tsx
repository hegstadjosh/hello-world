"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { FEED_SORTS, sortCaptions, type FeedItem, type FeedSort, type Vote } from "@/lib/feed";
import { CaptionRow } from "./caption-row";
import { AddCaption, TakeDown } from "./card-actions";

const postedAt = (iso: string) => new Date(iso).toLocaleString("en-US", {
  timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
});

function FeedCard({
  item,
  sort,
  signedIn,
  onVoteChange,
}: {
  item: FeedItem;
  sort: FeedSort;
  signedIn: boolean;
  onVoteChange: (generationId: string, captionId: number, next: { upvotes: number; downvotes: number; myVote: Vote }) => void;
}) {
  const people = item.captions.filter((caption) => caption.byHuman).length;
  const orderedCaptions = sortCaptions(item.captions, sort);
  return <li id={`g-${item.id}`} className="scroll-mt-6 overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
    <Image unoptimized src={item.imageUrl} alt={`Photo posted for “${item.theme}”`} width={800} height={600} className="aspect-[4/3] w-full object-cover" />
    <div className="p-6">
      <p className="text-xs font-semibold uppercase tracking-widest text-orange-800">{item.theme}{item.mine && <span className="ml-2 text-stone-500">· Yours</span>}</p>
      {people > 0 && <p className="mt-2 text-sm text-stone-500">{item.captions.length - people} by AI, {people} by {people === 1 ? "a person" : "people"}. {signedIn ? "Vote to see who wrote what." : "Sign in and vote to see who wrote what."}</p>}
      <ol className="mt-4 space-y-4">
        {orderedCaptions.map((caption) => (
          <CaptionRow
            key={caption.id}
            caption={caption}
            signedIn={signedIn}
            onVoteChange={(captionId, next) => onVoteChange(item.id, captionId, next)}
          />
        ))}
      </ol>
      {signedIn ? !item.wroteOne && <AddCaption generationId={item.id} />
        : <Link href="/login" className="mt-6 inline-block text-sm font-medium text-orange-800 underline underline-offset-4">Sign in to vote or add your own caption</Link>}
      <div className="mt-5 flex items-start justify-between gap-4 text-sm text-stone-500">
        <details className="min-w-0">
          <summary className="cursor-pointer">Posted {postedAt(item.createdAt)} · How the AI was asked</summary>
          <p className="mt-2 text-xs">Model: {item.model}</p>
          <pre className="mt-2 whitespace-pre-wrap rounded-lg bg-stone-100 p-3 font-mono text-xs leading-relaxed">{item.prompt}</pre>
        </details>
        {item.mine && <TakeDown generationId={item.id} />}
      </div>
    </div>
  </li>;
}

export function FeedSection({
  initialItems,
  initialSort,
  status,
  signedIn,
}: {
  initialItems: FeedItem[];
  initialSort: FeedSort;
  status: "ready" | "error";
  signedIn: boolean;
}) {
  const [sort, setSort] = useState<FeedSort>(initialSort);
  const [items, setItems] = useState<FeedItem[]>(initialItems);

  useEffect(() => {
    setItems(initialItems);
  }, [initialItems]);

  function selectSort(next: FeedSort) {
    setSort(next);
    if (typeof window !== "undefined") {
      const nextUrl = next === "top" ? "/" : `/?sort=${next}`;
      window.history.replaceState(null, "", nextUrl);
    }
  }

  function handleVoteChange(
    generationId: string,
    captionId: number,
    next: { upvotes: number; downvotes: number; myVote: Vote },
  ) {
    setItems((prev) =>
      prev.map((item) =>
        item.id !== generationId
          ? item
          : {
              ...item,
              captions: item.captions.map((caption) =>
                caption.id === captionId
                  ? { ...caption, upvotes: next.upvotes, downvotes: next.downvotes, myVote: next.myVote }
                  : caption,
              ),
            },
      ),
    );
  }

  return (
    <section aria-labelledby="feed-heading">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <h2 id="feed-heading" className="text-2xl font-semibold tracking-tight">Fresh captions</h2>
        {status === "ready" && items.length > 0 && (
          <nav aria-label="Sort captions" className="flex flex-wrap items-center gap-2 text-sm">
            <span className="font-medium text-stone-500">Sort captions</span>
            {(Object.entries(FEED_SORTS) as [FeedSort, string][]).map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => selectSort(value)}
                aria-pressed={value === sort}
                className={`cursor-pointer rounded-full border px-3 py-1.5 font-medium sm:px-4 ${value === sort ? "border-stone-900 bg-stone-900 text-white" : "border-stone-300 bg-white hover:border-stone-900"}`}
              >
                {label}
              </button>
            ))}
          </nav>
        )}
      </div>
      {status === "ready" && items.length > 0 && (
        <p className="-mt-2 mb-6 text-sm text-stone-500">
          {sort === "top"
            ? "Captions inside each photo are sorted by highest score (upvotes minus downvotes)."
            : sort === "votes"
              ? "Captions inside each photo are sorted by most total votes."
              : "Captions inside each photo are sorted with the newest caption first."}
        </p>
      )}
      {status === "error" ? (
        <p className="rounded-2xl border border-stone-200 bg-white p-8 text-stone-600">The feed isn’t available right now. Please try again shortly.</p>
      ) : items.length === 0 ? (
        <p className="rounded-2xl border border-stone-200 bg-white p-8 text-stone-600">No photos yet. Be the first to caption one.</p>
      ) : (
        <ul className="grid gap-6 sm:grid-cols-2">
          {items.map((item) => (
            <FeedCard key={item.id} item={item} sort={sort} signedIn={signedIn} onVoteChange={handleVoteChange} />
          ))}
        </ul>
      )}
    </section>
  );
}
