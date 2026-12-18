import { useEffect, useMemo, useState } from 'react';
import { MediaItem, MediaStatus, MediaType } from '../types';
import { fetchWatchProviders, getCachedWatchProviders, providerKey, WatchProvider } from '../services/tmdbService';
import { isCinemaCandidate, useNowPlaying } from './useNowPlaying';

/** Parallel TMDB lookups. Each lookup is 2 requests, so this stays well under TMDB's rate limit. */
const MAX_PARALLEL = 4;

const VISUAL_TYPES = [MediaType.MOVIE, MediaType.SHOW, MediaType.DOCUMENTARY];

export interface ProviderGroup {
  provider: WatchProvider;
  items: MediaItem[];
}

function providerType(item: MediaItem): 'movie' | 'show' | 'documentary' {
  return item.type === MediaType.SHOW ? 'show' : item.type === MediaType.DOCUMENTARY ? 'documentary' : 'movie';
}

/**
 * Where the saved movies, shows and documentaries are available right now.
 * Cinema comes from the daily now-playing list. Streaming services are loaded per title
 * (24-hour cache) only while `enabled` is true, so nothing runs until the overview opens.
 */
export function useAvailability(items: MediaItem[], enabled: boolean, includeCompleted: boolean) {
  const { ready: cinemaReady, isTitleInCinema } = useNowPlaying();

  const candidates = useMemo(
    () =>
      items.filter(
        item =>
          VISUAL_TYPES.includes(item.type) &&
          (includeCompleted || item.status === MediaStatus.PLANNED || item.status === MediaStatus.ACTIVE)
      ),
    [items, includeCompleted]
  );

  const [providersById, setProvidersById] = useState<Record<string, WatchProvider[]>>({});

  useEffect(() => {
    if (!enabled) return;
    let active = true;

    // Fill what the cache already has in one go, then load the rest in the background.
    const fromCache: Record<string, WatchProvider[]> = {};
    const missing: MediaItem[] = [];
    for (const item of candidates) {
      const cached = getCachedWatchProviders(item.title, providerType(item));
      if (cached) fromCache[item.id] = cached.providers;
      else missing.push(item);
    }
    setProvidersById(prev => ({ ...prev, ...fromCache }));

    let next = 0;
    const worker = async () => {
      while (active && next < missing.length) {
        const item = missing[next++];
        const result = await fetchWatchProviders(item.title, providerType(item));
        if (!active) return;
        setProvidersById(prev => ({ ...prev, [item.id]: result?.providers ?? [] }));
      }
    };
    for (let i = 0; i < Math.min(MAX_PARALLEL, missing.length); i++) worker();

    return () => {
      active = false;
    };
  }, [candidates, enabled]);

  const cinemaItems = useMemo(
    () => items.filter(item => isCinemaCandidate(item) && isTitleInCinema(item.title)),
    // isTitleInCinema reads a module-level index that is filled when cinemaReady turns true.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [items, cinemaReady]
  );

  const providerGroups = useMemo(() => {
    // Grouped by name: after merging variants, one service can carry different ids on different titles.
    const groups = new Map<string, ProviderGroup>();
    for (const item of candidates) {
      for (const provider of providersById[item.id] ?? []) {
        const key = providerKey(provider.name);
        const group = groups.get(key) ?? { provider, items: [] };
        group.items.push(item);
        groups.set(key, group);
      }
    }
    return [...groups.values()].sort((a, b) => b.items.length - a.items.length);
  }, [candidates, providersById]);

  const checked = candidates.filter(item => item.id in providersById).length;

  return { cinemaItems, providerGroups, checked, total: candidates.length };
}
