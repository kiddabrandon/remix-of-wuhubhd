import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { ArrowLeft, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { youtubeChannel, youtubeChannelShorts } from "@/lib/youtube.functions";

export const Route = createFileRoute("/_authenticated/youtube/channel/$channelId")({
  head: () => ({
    meta: [
      { title: "YouTube Channel — BarizzyHd" },
      { name: "description", content: "Browse a YouTube channel's recent uploads inside BarizzyHd." },
      { property: "og:title", content: "YouTube Channel — BarizzyHd" },
      { property: "og:description", content: "View channel info and recent videos without leaving BarizzyHd." },
      { property: "og:type", content: "profile" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ChannelPage,
});

function ChannelPage() {
  const { channelId } = Route.useParams();
  const [tab, setTab] = useState<"videos" | "shorts">("videos");
  const fetchChannel = useServerFn(youtubeChannel);
  const fetchShorts = useServerFn(youtubeChannelShorts);

  const { data: channel, isFetching } = useQuery({
    queryKey: ["youtube-channel", channelId],
    queryFn: () => fetchChannel({ data: { id: channelId } }),
    staleTime: 15 * 60_000,
  });

  const { data: shorts, isFetching: shortsLoading } = useQuery({
    queryKey: ["youtube-channel-shorts", channelId],
    queryFn: () => fetchShorts({ data: { id: channelId } }),
    enabled: Boolean(channel) && tab === "shorts",
    staleTime: 15 * 60_000,
  });

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-8 sm:py-8">
      <Link to="/youtube" className="inline-flex items-center gap-1.5 text-xs text-neutral-400 hover:text-white">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to YouTube
      </Link>

      {isFetching && !channel && <p className="mt-10 text-sm text-neutral-500">Loading channel…</p>}
      {!isFetching && !channel && <p className="mt-10 text-sm text-neutral-500">Channel not found.</p>}

      {channel && (
        <>
          <div className="mt-4 overflow-hidden rounded-2xl bg-neutral-900 ring-1 ring-white/5">
            <div className="relative h-24 w-full bg-neutral-800 sm:h-40">
              {channel.banner && <img src={channel.banner} alt="" className="h-full w-full object-cover" />}
            </div>
            <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
              <div className="-mt-10 h-20 w-20 shrink-0 overflow-hidden rounded-full ring-4 ring-black sm:h-24 sm:w-24">
                {channel.avatar && <img src={channel.avatar} alt={channel.title} className="h-full w-full object-cover" />}
              </div>
              <div className="min-w-0">
                <h1 className="truncate font-display text-xl font-bold sm:text-2xl">{channel.title}</h1>
                {channel.subscribers && (
                  <p className="mt-0.5 flex items-center gap-1.5 text-xs text-neutral-400">
                    <Users className="h-3.5 w-3.5" /> {channel.subscribers}
                  </p>
                )}
                {channel.description && (
                  <p className="mt-1.5 line-clamp-2 max-w-2xl text-xs text-neutral-500">{channel.description}</p>
                )}
              </div>
            </div>
          </div>

          <div role="tablist" aria-label="Channel videos" className="mt-6 flex gap-2 border-b border-border">
            {(["videos", "shorts"] as const).map((value) => (
              <Button
                key={value}
                type="button"
                role="tab"
                aria-selected={tab === value}
                variant={tab === value ? "secondary" : "ghost"}
                onClick={() => setTab(value)}
                className={`h-10 rounded-none border-b-2 px-4 capitalize ${tab === value ? "border-accent text-foreground" : "border-transparent text-muted-foreground"}`}
              >
                {value}
              </Button>
            ))}
          </div>

          {tab === "videos" ? (
            <div role="tabpanel" className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {channel.videos.map((v) => (
                <Link key={v.id} to="/youtube/$id" params={{ id: v.id }} className="group block min-w-0">
                  <div className="relative aspect-video w-full overflow-hidden rounded-lg bg-card ring-1 ring-border">
                    <img
                      src={v.thumbnail}
                      alt={v.title}
                      loading="lazy"
                      className="h-full w-full object-cover transition group-hover:scale-[1.03]"
                    />
                  </div>
                  <div className="mt-2 line-clamp-2 text-sm font-medium">{v.title}</div>
                  {v.published && <div className="mt-0.5 truncate text-xs text-muted-foreground">{v.published}</div>}
                </Link>
              ))}
              {channel.videos.length === 0 && (
                <p className="col-span-full text-sm text-muted-foreground">No videos found for this channel.</p>
              )}
            </div>
          ) : (
            <div role="tabpanel" className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {shortsLoading && !shorts?.length && <p className="col-span-full text-sm text-muted-foreground">Loading Shorts…</p>}
              {!shortsLoading && !shorts?.length && <p className="col-span-full text-sm text-muted-foreground">No Shorts found for this channel.</p>}
              {shorts?.map((short) => (
                <Link
                  key={short.id}
                  to="/youtube/$id"
                  params={{ id: short.id }}
                  search={{ shorts: 1 } as never}
                  className="group min-w-0"
                >
                  <div className="relative aspect-[9/16] w-full overflow-hidden rounded-lg bg-card ring-1 ring-border">
                    <img src={short.thumbnail} alt={short.title} loading="lazy" className="h-full w-full object-cover transition group-hover:scale-[1.03]" />
                  </div>
                  <div className="mt-1.5 line-clamp-2 text-xs font-medium sm:text-sm">{short.title}</div>
                  {short.views && <div className="mt-0.5 truncate text-[11px] text-muted-foreground">{short.views}</div>}
                </Link>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
