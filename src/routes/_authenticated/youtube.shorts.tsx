import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState, type TouchEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, ChevronDown, ChevronUp, Search } from "lucide-react";
import { shortsFeed } from "@/lib/youtube.functions";
import { YoutubePlayer } from "@/components/youtube/YoutubePlayer";

export const Route = createFileRoute("/_authenticated/youtube/shorts")({
  head: () => ({
    meta: [
      { title: "Shorts — BarizzyHd" },
      { name: "description", content: "Watch and swipe through YouTube Shorts on BarizzyHd." },
      { property: "og:title", content: "Shorts — BarizzyHd" },
      { property: "og:description", content: "A full-screen Shorts feed with YouTube's built-in controls." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ShortsPage,
});

function ShortsPage() {
  const feed = useServerFn(shortsFeed);
  const [term, setTerm] = useState("");
  const [query, setQuery] = useState("shorts");
  const [index, setIndex] = useState(0);
  const [searchOpen, setSearchOpen] = useState(false);
  const touchY = useRef<number | null>(null);
  const lastWheelAt = useRef(0);

  const { data, isFetching, isError, refetch } = useQuery({
    queryKey: ["shorts-feed", query],
    queryFn: () => feed({ data: { q: query, limit: 30 } }),
    staleTime: 5 * 60_000,
    retry: 2,
  });

  const shorts = data ?? [];
  const active = shorts[index];

  useEffect(() => {
    setIndex(0);
  }, [query]);

  const go = (delta: number) => {
    setIndex((current) => Math.min(Math.max(current + delta, 0), Math.max(shorts.length - 1, 0)));
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement) {
        if (event.key === "Escape") setSearchOpen(false);
        return;
      }
      if (event.key === "ArrowDown") go(1);
      if (event.key === "ArrowUp") go(-1);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [shorts.length]);

  const onTouchStart = (event: TouchEvent<HTMLElement>) => {
    touchY.current = event.touches[0]?.clientY ?? null;
  };

  const onTouchEnd = (event: TouchEvent<HTMLElement>) => {
    const start = touchY.current;
    const end = event.changedTouches[0]?.clientY;
    touchY.current = null;
    if (start == null || end == null || Math.abs(start - end) < 55) return;
    go(start > end ? 1 : -1);
  };

  return (
    <main
      className="fixed inset-0 z-[80] h-[100dvh] w-full overflow-hidden bg-black text-white"
      onWheel={(event) => {
        const now = Date.now();
        if (now - lastWheelAt.current < 550 || Math.abs(event.deltaY) < 35) return;
        lastWheelAt.current = now;
        go(event.deltaY > 0 ? 1 : -1);
      }}
    >
      {active && (
        <>
          <div className="absolute inset-0">
            <YoutubePlayer key={active.id} videoId={active.id} vertical autoplay onEnded={() => go(1)} className="h-full w-full" />
          </div>
          <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 z-10 h-40 bg-linear-to-b from-black/75 to-transparent" />
          <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-48 bg-linear-to-t from-black/75 to-transparent" />

          <div
            role="group"
            aria-label="Swipe here to move between Shorts"
            className="absolute inset-y-28 left-0 z-20 flex w-7 touch-none items-center justify-center sm:w-10"
            onTouchStart={onTouchStart}
            onTouchEnd={onTouchEnd}
          >
            <span className="flex flex-col items-center gap-1 rounded-full bg-black/35 px-1 py-2 text-white/60">
              <ChevronUp className="h-3 w-3" />
              <ChevronDown className="h-3 w-3" />
            </span>
          </div>

          <div
            className="absolute bottom-[calc(6.5rem+env(safe-area-inset-bottom))] left-4 right-12 z-20 max-w-xl sm:left-[max(2rem,calc((100vw-40rem)/2))]"
            onTouchStart={onTouchStart}
            onTouchEnd={onTouchEnd}
          >
            <p className="line-clamp-2 text-sm font-semibold drop-shadow sm:text-base">{active.title}</p>
            {active.views && <p className="mt-1 text-xs text-white/75 drop-shadow">{active.views}</p>}
          </div>
        </>
      )}

      <header className="absolute inset-x-0 top-0 z-30 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-6">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-2">
          <Link to="/youtube" className="inline-flex min-h-10 items-center gap-2 rounded-full bg-black/45 px-3 text-sm text-white backdrop-blur-sm">
            <ArrowLeft className="h-4 w-4" /> YouTube
          </Link>
          <div className="min-w-0 text-center">
            <h1 className="text-sm font-bold tracking-wide">Shorts</h1>
            <p className="text-[11px] tabular-nums text-white/70">{shorts.length ? `${index + 1} / ${shorts.length}` : "Video feed"}</p>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label="Previous Short"
              title="Previous Short"
              disabled={!active || index === 0}
              onClick={() => go(-1)}
              className="grid h-10 w-10 place-items-center rounded-full bg-black/45 text-white backdrop-blur-sm disabled:opacity-35"
            >
              <ChevronUp className="h-5 w-5" />
            </button>
            <button
              type="button"
              aria-label="Next Short"
              title="Next Short"
              disabled={!active || index >= shorts.length - 1}
              onClick={() => go(1)}
              className="grid h-10 w-10 place-items-center rounded-full bg-black/45 text-white backdrop-blur-sm disabled:opacity-35"
            >
              <ChevronDown className="h-5 w-5" />
            </button>
            <button
              type="button"
              aria-label={searchOpen ? "Close Shorts search" : "Search Shorts"}
              onClick={() => setSearchOpen((open) => !open)}
              className="grid h-10 w-10 place-items-center rounded-full bg-black/45 text-white backdrop-blur-sm"
            >
              <Search className="h-4 w-4" />
            </button>
          </div>
        </div>

        {searchOpen && (
          <form
            className="mx-auto mt-3 flex max-w-3xl gap-2 rounded-2xl border border-white/10 bg-black/75 p-2 backdrop-blur-md"
            onSubmit={(event) => {
              event.preventDefault();
              const nextQuery = term.trim();
              if (!nextQuery) return;
              setIndex(0);
              setQuery(nextQuery);
              setSearchOpen(false);
            }}
          >
            <input
              autoFocus
              value={term}
              onChange={(event) => setTerm(event.target.value)}
              placeholder="Search Shorts"
              aria-label="Search Shorts"
              className="min-w-0 flex-1 bg-transparent px-3 text-sm outline-hidden placeholder:text-white/50"
            />
            <button type="submit" className="rounded-full px-4 py-2 text-sm font-semibold text-black" style={{ background: "var(--accent)" }}>
              Search
            </button>
          </form>
        )}
      </header>

      {!active && (
        <section className="absolute inset-0 z-20 grid place-items-center px-6 text-center">
          <div className="max-w-sm">
            <h2 className="text-lg font-semibold">
              {isFetching ? "Loading Shorts…" : isError ? "Shorts couldn’t load right now." : "No Shorts found."}
            </h2>
            {!isFetching && (
              <button
                type="button"
                onClick={() => void refetch()}
                className="mt-4 rounded-full border border-white/20 bg-white/10 px-4 py-2 text-sm hover:bg-white/15"
              >
                Try again
              </button>
            )}
          </div>
        </section>
      )}
    </main>
  );
}