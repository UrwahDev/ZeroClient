"use client";

import { Box, Cuboid, Database, Image as ImageIcon, Sparkles } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { ProfileContentSection } from "@/lib/types";
import { cn } from "@/lib/utils";

export type ContentArtworkResolution = {
  cachedIconPath?: string | null;
  remoteIconUrl?: string | null;
  modrinthProjectId?: string | null;
  downloads?: number;
  slug?: string;
  description?: string;
  tags?: string[];
};

type ArtworkItem = {
  id?: string;
  name: string;
  iconText?: string;
  iconBg?: string;
  iconUrl?: string | null;
  remoteIconUrl?: string | null;
  cachedIconPath?: string | null;
  localIconPath?: string | null;
  modrinthProjectId?: string | null;
  contentType?: ProfileContentSection;
  fallbackType?: ProfileContentSection;
  slug?: string;
};

const FALLBACK_ICONS = {
  mods: Box,
  modpacks: Cuboid,
  resourcepacks: ImageIcon,
  shaders: Sparkles,
  datapacks: Database,
} satisfies Record<ProfileContentSection, React.ElementType>;

export function ContentArtwork({
  item,
  type,
  className,
  iconClassName,
  onResolved,
}: {
  item: ArtworkItem;
  type?: ProfileContentSection;
  className?: string;
  iconClassName?: string;
  onResolved?: (resolution: ContentArtworkResolution) => void;
}) {
  const contentType = type ?? item.contentType ?? item.fallbackType ?? "mods";
  const FallbackIcon = FALLBACK_ICONS[contentType];
  const browserSource = item.remoteIconUrl ?? item.iconUrl ?? null;
  const desktopAvailable = typeof window !== "undefined" && Boolean(window.peraDesktop?.resolveContentIcon);
  const requestKey = `${item.cachedIconPath ?? ""}|${item.localIconPath ?? ""}|${browserSource ?? ""}|${item.modrinthProjectId ?? ""}`;
  const [resolved, setResolved] = useState<{ key: string; source: string | null }>({ key: "", source: null });
  const [failedBrowserSource, setFailedBrowserSource] = useState<string | null>(null);
  const retry = useRef(false);
  const onResolvedRef = useRef(onResolved);

  useEffect(() => {
    onResolvedRef.current = onResolved;
  }, [onResolved]);

  useEffect(() => {
    let cancelled = false;
    retry.current = false;
    const desktop = window.peraDesktop;
    if (!desktop?.resolveContentIcon) return;
    desktop.resolveContentIcon<ContentArtworkResolution & { src?: string | null }>({
      cachedIconPath: item.cachedIconPath,
      localIconPath: item.localIconPath,
      remoteIconUrl: item.remoteIconUrl,
      iconUrl: item.iconUrl,
      modrinthProjectId: item.modrinthProjectId,
      cacheKey: item.modrinthProjectId ?? item.id ?? item.slug ?? item.name,
    }).then((resolution) => {
      if (cancelled) return;
      setResolved({ key: requestKey, source: resolution.src ?? null });
      onResolvedRef.current?.(resolution);
    }).catch(() => {
      if (!cancelled) setResolved({ key: requestKey, source: null });
    });
    return () => { cancelled = true; };
  }, [
    browserSource,
    item.cachedIconPath,
    item.iconUrl,
    item.id,
    item.localIconPath,
    item.modrinthProjectId,
    item.name,
    item.remoteIconUrl,
    item.slug,
    requestKey,
  ]);

  const retryImage = () => {
    if (!window.peraDesktop?.resolveContentIcon) {
      setFailedBrowserSource(browserSource);
      return;
    }
    if (retry.current) {
      setResolved({ key: requestKey, source: null });
      return;
    }
    retry.current = true;
    window.peraDesktop.resolveContentIcon<ContentArtworkResolution & { src?: string | null }>({
      remoteIconUrl: item.remoteIconUrl,
      iconUrl: item.iconUrl,
      modrinthProjectId: item.modrinthProjectId,
      cacheKey: item.modrinthProjectId ?? item.id ?? item.slug ?? item.name,
      forceRefresh: true,
    }).then((resolution) => {
      setResolved({ key: requestKey, source: resolution.src ?? null });
      onResolvedRef.current?.(resolution);
    }).catch(() => setResolved({ key: requestKey, source: null }));
  };
  const displaySource = desktopAvailable ? (resolved.key === requestKey ? resolved.source : null) : failedBrowserSource === browserSource ? null : browserSource;
  const displayLoading = desktopAvailable && resolved.key !== requestKey && Boolean(item.cachedIconPath || item.localIconPath || browserSource || item.modrinthProjectId);

  return (
    <span className={cn("relative grid shrink-0 place-items-center overflow-hidden rounded-xl border border-white/[.09] bg-[#111316]", className)}>
      {displaySource ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={displaySource} alt="" className="size-full object-cover" onError={retryImage} />
      ) : displayLoading ? (
        <span className="fc-skeleton size-full" aria-hidden="true" />
      ) : (
        <FallbackIcon className={cn("size-5 text-mist-500", iconClassName)} aria-hidden="true" />
      )}
    </span>
  );
}