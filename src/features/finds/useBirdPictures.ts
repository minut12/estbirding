// src/features/finds/useBirdPictures.ts
// P219: avatars by Estonian name, from the app's own cache; loaded once when the push opened the app on an empty cache.
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { fetchSharedAvatars, getMergedAvatars, type AvatarMap } from '@/lib/avatar-storage';
import { getSpeciesMeta } from '@/lib/speciesMeta';
import { speciesPhotos, type SpeciesPhoto } from './findsApi';

/** Elurikkus calls these species by another name than the photos do. */
const PHOTO_NAMES: Record<string, string> = { Vares: 'Hallvares', Rabahani: 'Taiga-rabahani', Lepalind: 'Aed-lepalind' };
const photoName = (name: string) => PHOTO_NAMES[name] ?? name;
const withAliases = (avatars: AvatarMap): AvatarMap => {
  const out = { ...avatars };
  for (const [name, other] of Object.entries(PHOTO_NAMES)) if (!out[name] && out[other]) out[name] = out[other];
  return out;
};

export function useAvatars(): AvatarMap {
  const { data } = useQuery({
    queryKey: ['find-avatars'],
    queryFn: async () => {
      const cached = getMergedAvatars();
      return withAliases(Object.keys(cached).length > 0 ? cached : await fetchSharedAvatars());
    },
    staleTime: 10 * 60_000,
  });
  return data ?? {};
}

/** Bigger photos by Estonian name. Species without one get their avatar. */
export function useSpeciesPhotos(names: readonly string[]): Record<string, SpeciesPhoto> {
  const wanted = [...new Set(names)].sort();
  const { data } = useQuery({
    queryKey: ['find-species-photos', wanted],
    queryFn: () => speciesPhotos(wanted.map((name) => {
      const meta = getSpeciesMeta(photoName(name));
      return { name, ebirdCode: meta.ebirdCode, latin: meta.scientificName };
    })),
    enabled: wanted.length > 0,
    staleTime: Infinity,
    placeholderData: keepPreviousData,
  });
  return data ?? {};
}
