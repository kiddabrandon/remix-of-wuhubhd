import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { ArrowLeft, Loader2, Play, Star } from "lucide-react";
import { animeById } from "@/lib/anilist";
import {
  animeEpisodes,
  animeWatch,
  animeExtras,
  type AnimeCharacter,
  type AnimeRelated,
} from "@/lib/anime.functions";
import { HlsPlayer } from "@/components/HlsPlayer";
import { useSiteConfig } from "@/lib/site-config";
import { ANIME_API_PROVIDERS, DEFAULT_ANIME_PROVIDERS } from "@/lib/servers";

const detailQO = (id: number) =>
  queryOptions({
    queryKey: ["anime", "detail", id],
    queryFn: () => animeById(id),
    staleTime: 10 * 60_000,
  });

export const Route = createFileRoute("/_authenticated/anime/$id")({
  head: ({ params }) => ({
    meta: [
      { title: `Anime #${params.id} — BarizzyHd` },
      { name: "description", content: "Watch anime episodes and explore related series on BarizzyHd." },
      { property: "og:title", content: `Anime #${params.id} — BarizzyHd` },
      { property: "og:description", content: "Watch anime episodes and explore related series on BarizzyHd." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  errorComponent: ({ error, reset }) => (
    <div className="mx-auto max-w-lg px-6 py-24 text-center">
      <div className="text-2xl font-semibold">Couldn't load this title</div>
      <p className="mt-2 text-sm text-neutral-400">{(error as Error)?.message}</p>
      <button
        onClick={() => reset()}
        className="mt-6 rounded-full px-4 py-2 text-sm font-medium text-black"
        style={{ background: "var(--accent)" }}
      >
        Retry
      </button>
    </div>
  ),
  notFoundComponent: () => <div className="p-12 text-center">Anime not found</div>,
  component: AnimeDetail,
});

function AnimeDetail() {
  const params = Route.useParams();
  const id = Number(params.id);
  const { data, isLoading } = useQuery(detailQO(id));
  const site = useSiteConfig();
  // Saved admin lists may predate new providers — keep their order, append the rest.
  const saved = (site.animeProviders ?? []).filter((p) => ANIME_API_PROVIDERS.some((a) => a.id === p));
  const providerIds = [...saved, ...DEFAULT_ANIME_PROVIDERS.filter((p) => !saved.includes(p))];
  const providers = providerIds
    .map((pid) => ANIME_API_PROVIDERS.find((p) => p.id === pid))
    .filter(Boolean) as (typeof ANIME_API_PROVIDERS)[number][];
  const [provider, setProvider] = useState<string>(providers[0]?.id ?? "videasy");
  const [audio, setAudio] = useState<"sub" | "dub">("sub");
  const [selected, setSelected] = useState<string | null>(null);
  // Direct streams from some hosts refuse cross-site playback; when that
  // happens we fall back to the provider's own embedded player, and if that
  // provider has nothing playable we rotate to the next one, same episode.
  const [streamFailed, setStreamFailed] = useState(false);
  const [failedProviders, setFailedProviders] = useState<string[]>([]);
  const [pendingNumber, setPendingNumber] = useState<number | null>(null);
  const onStreamError = useCallback(() => setStreamFailed(true), []);
  const dubSupported = provider !== "animepahe";
  const dub = audio === "dub" && dubSupported;
  const { data: epData, isLoading: epLoading } = useQuery({
    queryKey: ["anime", "episodes", id, data?.idMal, data?.title, data?.episodes, provider, dub],
    queryFn: () =>
      animeEpisodes({
        data: {
          id,
          malId: data?.idMal ?? undefined,
          title: data?.title,
          episodeCount: data?.episodes ?? undefined,
          provider,
          dub,
        },
      }),
    enabled: !!data,
    staleTime: 5 * 60_000,
  });

  const episodes = epData?.episodes ?? [];
  const activeId = selected ?? episodes[0]?.id ?? null;
  const activeEp = episodes.find((e) => e.id === activeId) ?? episodes[0];

  const { data: watchData, isFetching: watchFetching } = useQuery({
    queryKey: ["anime", "watch", activeId, provider, dub],
    queryFn: () =>
      animeWatch({ data: { episodeId: activeId as string, provider, dub } }),
    enabled: !!activeId && !epLoading,
    staleTime: 60_000,
  });

  const bestSource = useMemo(() => {
    const sources = watchData?.sources ?? [];
    // Prefer default/backup labeled quality, else first m3u8, else first.
    return (
      sources.find((s: { isM3U8: boolean; quality: string }) => s.isM3U8 && /default|auto/i.test(s.quality)) ||
      sources.find((s: { isM3U8: boolean }) => s.isM3U8) ||
      sources[0] ||
      null
    );
  }, [watchData]);

  const watchKey = `${activeId ?? ""}|${provider}|${dub}`;

  // Restore the chosen episode after an automatic provider rotation.
  useEffect(() => {
    if (pendingNumber == null || !epData) return;
    const match = episodes.find((e) => e.number === pendingNumber);
    if (match) setSelected(match.id);
    setPendingNumber(null);
  }, [epData, pendingNumber, episodes]);

  // Direct stream failed and no usable embed: rotate to the next provider.
  useEffect(() => {
    if (!streamFailed || watchData?.embed || watchFetching || !activeEp) return;
    const candidates = providers.filter(
      (p) => p.id !== provider && !failedProviders.includes(p.id),
    );
    if (!candidates.length) return; // every provider tried — show the error
    setFailedProviders((f) => [...f, provider]);
    setPendingNumber(activeEp.number);
    setStreamFailed(false);
    setProvider(candidates[0].id);
    setSelected(null);
  }, [streamFailed, watchData, watchFetching, activeEp, providers, provider, failedProviders]);

  const { data: extras } = useQuery({
    queryKey: ["anime", "extras", id],
    queryFn: () => animeExtras({ data: { id } }),
    enabled: !!data,
    staleTime: 30 * 60_000,
  });

  if (isLoading || !data) {
    return (
      <div className="grid min-h-[60vh] place-items-center text-sm text-neutral-500">
        <Loader2 className="h-5 w-5 animate-spin" />
      </div>
    );
  }

  return (
    <div>
      <div className="relative h-[42vh] min-h-[280px] w-full overflow-hidden">
        {data.banner || data.poster ? (
          <img
            src={data.banner || data.poster || ""}
            alt={data.title}
            className="h-full w-full object-cover"
          />
        ) : null}
        <div className="absolute inset-0 bg-gradient-to-t from-black via-black/50 to-transparent" />
        <Link
          to="/anime"
          className="absolute left-4 top-4 inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/60 px-3 py-1.5 text-xs backdrop-blur hover:bg-black/80 sm:left-8"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back
        </Link>
      </div>
      <div className="mx-auto max-w-6xl px-4 pb-16 sm:px-8">
        <div className="grid gap-6 sm:grid-cols-[220px_1fr] -mt-24 sm:-mt-32">
          <div className="relative aspect-[2/3] w-40 overflow-hidden rounded-xl bg-neutral-900 ring-1 ring-white/10 sm:w-full">
            {data.poster && (
              <img src={data.poster} alt={data.title} className="h-full w-full object-cover" />
            )}
          </div>
          <div className="min-w-0">
            <h1 className="font-display text-2xl font-bold sm:text-4xl">{data.title}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-neutral-400">
              {data.year && <span>{data.year}</span>}
              {data.format && <span>· {data.format}</span>}
              {data.episodes && <span>· {data.episodes} episodes</span>}
              {data.score != null && (
                <span className="inline-flex items-center gap-1">
                  · <Star className="h-3 w-3" style={{ color: "var(--accent)" }} /> {data.score.toFixed(1)}
                </span>
              )}
            </div>
            {data.genres.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {data.genres.map((g) => (
                  <span
                    key={g}
                    className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] text-neutral-300"
                  >
                    {g}
                  </span>
                ))}
              </div>
            )}
            {data.overview && (
              <p className="mt-4 max-w-2xl text-sm leading-relaxed text-neutral-300">
                {data.overview}
              </p>
            )}
          </div>
        </div>

        {/* Player + episodes */}
        <div className="mt-10 grid gap-6 lg:grid-cols-[1fr_320px]">
          <div className="space-y-3">
            {activeEp && bestSource && !streamFailed && (
              bestSource.isM3U8 ? (
                <HlsPlayer
                  key={watchKey}
                  src={bestSource.url}
                  poster={data.banner || data.poster}
                  onError={onStreamError}
                />
              ) : (
                <div className="aspect-video w-full overflow-hidden rounded-xl bg-black ring-1 ring-white/10">
                  <video
                    key={watchKey}
                    src={bestSource.url}
                    controls
                    playsInline
                    className="h-full w-full"
                    onError={onStreamError}
                  />
                </div>
              )
            )}
            {activeEp && (!bestSource || streamFailed) && watchData?.embed && (
              <div className="space-y-2">
                {streamFailed && (
                  <div className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-center text-[11px] text-neutral-300">
                    Direct stream unavailable — using the provider player instead.
                  </div>
                )}
                <div className="aspect-video w-full overflow-hidden rounded-xl bg-black ring-1 ring-white/10">
                  <iframe
                    key={watchKey}
                    src={watchData.embed}
                    title={`${data.title} — episode ${activeEp.number}`}
                    className="h-full w-full"
                    allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                    allowFullScreen
                    referrerPolicy="no-referrer"
                    loading="lazy"
                  />
                </div>
              </div>
            )}
            {activeEp && (!bestSource || streamFailed) && !watchData?.embed && watchFetching && (
              <div className="flex aspect-video items-center justify-center rounded-xl bg-black text-sm text-neutral-400 ring-1 ring-white/10">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Fetching stream…
              </div>
            )}
            {activeEp && (!bestSource || streamFailed) && !watchData?.embed && !watchFetching && (
              <div className="flex aspect-video flex-col items-center justify-center gap-2 rounded-xl bg-black text-sm text-neutral-400 ring-1 ring-white/10">
                <div>{watchData?.error || `No stream available from ${provider}.`}</div>
                <div className="text-xs text-neutral-500">Try a different provider.</div>
              </div>
            )}
            {failedProviders.length > 0 && (
              <div className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-center text-[11px] text-neutral-300">
                {failedProviders.join(", ")} couldn't play this episode — now using{" "}
                {providers.find((p) => p.id === provider)?.name ?? provider}.
              </div>
            )}

            {activeEp ? null : (
              <div className="flex aspect-video items-center justify-center rounded-xl bg-black text-sm text-neutral-400 ring-1 ring-white/10">
                {epLoading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading episodes…
                  </>
                ) : (
                  "No episodes available for this provider yet — try another provider."
                )}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-3 text-xs text-neutral-400">
              <div className="inline-flex items-center gap-2">
                <span className="text-neutral-500">Provider</span>
                <select
                  value={provider}
                  onChange={(e) => {
                    setProvider(e.target.value);
                    setSelected(null);
                    setStreamFailed(false);
                    setFailedProviders([]);
                  }}
                  className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs outline-none"
                >
                  {providers.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>
              <div className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/5 p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => {
                    setAudio("sub");
                    setSelected(null);
                    setStreamFailed(false);
                    setFailedProviders([]);
                  }}
                  className={`rounded-full px-2.5 py-1 transition ${
                    audio === "sub" ? "text-black" : "text-neutral-300 hover:text-white"
                  }`}
                  style={audio === "sub" ? { background: "var(--accent)" } : undefined}
                >
                  Sub
                </button>
                <button
                  type="button"
                  disabled={!dubSupported}
                  title={dubSupported ? "Dubbed episodes" : "Dub not available on this provider"}
                  onClick={() => {
                    setAudio("dub");
                    setSelected(null);
                    setStreamFailed(false);
                    setFailedProviders([]);
                  }}
                  className={`rounded-full px-2.5 py-1 transition disabled:opacity-40 ${
                    audio === "dub" && dubSupported ? "text-black" : "text-neutral-300 hover:text-white"
                  }`}
                  style={audio === "dub" && dubSupported ? { background: "var(--accent)" } : undefined}
                >
                  Dub
                </button>
              </div>
              {activeEp && (
                <span>
                  Episode {activeEp.number}
                  {activeEp.title ? ` · ${activeEp.title}` : ""}
                </span>
              )}
            </div>
            {data.trailer && (
              <div className="pt-4">
                <div className="mb-2 text-xs uppercase tracking-widest text-neutral-500">Trailer</div>
                <div className="aspect-video max-w-2xl overflow-hidden rounded-xl bg-black ring-1 ring-white/10">
                  <iframe
                    title={`${data.title} trailer`}
                    src={`https://www.youtube-nocookie.com/embed/${data.trailer.youtubeKey}?rel=0`}
                    allow="autoplay; encrypted-media; picture-in-picture"
                    allowFullScreen
                    className="h-full w-full"
                  />
                </div>
              </div>
            )}
          </div>

          <aside className="rounded-2xl border border-white/5 bg-[#0b0b0c]">
            <div className="border-b border-white/5 p-4">
              <div className="text-[11px] tracking-widest text-neutral-500 uppercase">
                Episodes ({episodes.length})
              </div>
            </div>
            <div className="scrollbar-none max-h-[560px] overflow-y-auto p-2">
              {epLoading && (
                <div className="p-4 text-sm text-neutral-500">Loading…</div>
              )}
              {!epLoading && episodes.length === 0 && (
                <div className="p-4 text-sm text-neutral-500">
                  No episodes found for this provider.
                </div>
              )}
              {episodes.map((ep) => {
                const active = ep.id === activeId;
                return (
                  <button
                    key={ep.id}
                    onClick={() => {
                      setSelected(ep.id);
                      setStreamFailed(false);
                      setFailedProviders([]);
                    }}
                    className={`group flex w-full items-start gap-3 rounded-xl p-2 text-left transition ${
                      active ? "bg-accent-soft ring-1 ring-[var(--accent)]" : "hover:bg-white/5"
                    }`}
                  >
                    <div className="relative h-14 w-24 shrink-0 overflow-hidden rounded-md bg-neutral-900">
                      {ep.image ? (
                        <img src={ep.image} alt="" className="h-full w-full object-cover" />
                      ) : (
                        <div className="flex h-full items-center justify-center text-xs text-neutral-500">
                          Ep {ep.number}
                        </div>
                      )}
                      {active && (
                        <div className="absolute inset-0 flex items-center justify-center bg-black/50">
                          <Play className="h-4 w-4 fill-current" style={{ color: "var(--accent)" }} />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1 py-0.5">
                      <div className="truncate text-sm">
                        <span className="text-neutral-500">Ep {ep.number}</span>
                        {ep.title ? ` · ${ep.title}` : ""}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>
        </div>

        {/* AniPub-style extras */}
        {extras && extras.characters.length > 0 && (
          <section className="mt-12">
            <h2 className="font-display text-lg font-semibold">Characters</h2>
            <div className="scrollbar-none mt-4 flex gap-4 overflow-x-auto pb-2">
              {extras.characters.map((c) => (
                <CharacterCard key={c.name + c.role} character={c} />
              ))}
            </div>
          </section>
        )}
        {extras && extras.relations.length > 0 && (
          <section className="mt-10">
            <h2 className="font-display text-lg font-semibold">Related anime</h2>
            <div className="scrollbar-none mt-4 flex gap-4 overflow-x-auto pb-2">
              {extras.relations.map((r) => (
                <PosterLink
                  key={`${r.id}-${r.relation}`}
                  id={r.id}
                  title={r.title}
                  poster={r.poster}
                  caption={r.relation}
                />
              ))}
            </div>
          </section>
        )}
        {extras && extras.recommendations.length > 0 && (
          <section className="mt-10 pb-4">
            <h2 className="font-display text-lg font-semibold">You may also like</h2>
            <div className="scrollbar-none mt-4 flex gap-4 overflow-x-auto pb-2">
              {extras.recommendations.map((r) => (
                <PosterLink key={r.id} id={r.id} title={r.title} poster={r.poster} />
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

function CharacterCard({ character: c }: { character: AnimeCharacter }) {
  return (
    <div className="w-28 shrink-0 text-center">
      <div className="mx-auto aspect-square w-24 overflow-hidden rounded-full bg-neutral-900 ring-1 ring-white/10">
        {c.image && <img src={c.image} alt={c.name} loading="lazy" className="h-full w-full object-cover" />}
      </div>
      <div className="mt-2 truncate text-xs font-medium text-neutral-200">{c.name}</div>
      <div className="truncate text-[11px] text-neutral-500">
        {c.role}
        {c.voiceActor ? ` · ${c.voiceActor}` : ""}
      </div>
    </div>
  );
}

function PosterLink({
  id,
  title,
  poster,
  caption,
}: {
  id: number;
  title: string;
  poster: string | null;
  caption?: string;
}) {
  return (
    <Link to="/anime/$id" params={{ id: String(id) }} className="group w-32 shrink-0">
      <div className="aspect-[2/3] overflow-hidden rounded-xl bg-neutral-900 ring-1 ring-white/5">
        {poster && (
          <img
            src={poster}
            alt={title}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
        )}
      </div>
      <div className="mt-2 truncate text-sm text-neutral-200 group-hover:text-white">{title}</div>
      {caption && <div className="truncate text-xs text-neutral-500">{caption}</div>}
    </Link>
  );
}
