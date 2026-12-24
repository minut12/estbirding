// src/features/finds/useBirdPictures.ts
// P219: avatars by Estonian name, from the app's own cache; loaded once when the push opened the app on an empty cache.
import { useQuery } from '@tanstack/react-query';
import { fetchSharedAvatars, getMergedAvatars, type AvatarMap } from '@/lib/avatar-storage';
import { getSpeciesMeta } from '@/lib/speciesMeta';
import { speciesPhoto, type SpeciesPhoto } from './findsApi';

export function useAvatars(): AvatarMap {
  const { data } = useQuery({
    queryKey: ['find-avatars'],
    queryFn: async () => {
      const cached = getMergedAvatars();
      return Object.keys(cached).length > 0 ? cached : fetchSharedAvatars();
    },
    staleTime: 10 * 60_000,
  });
  return data ?? {};
}

export function useSpeciesPhoto(species: string | undefined): SpeciesPhoto | null {
  const { data } = useQuery({
    queryKey: ['find-photo', species],
    queryFn: () => {
      const meta = getSpeciesMeta(species ?? '');
      return speciesPhoto(meta.ebirdCode, meta.scientificName);
    },
    enabled: !!species,
    staleTime: Infinity,
  });
  return data ?? null;
}
