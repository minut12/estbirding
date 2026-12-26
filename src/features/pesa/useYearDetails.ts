// src/features/pesa/useYearDetails.ts
// P218n/P218o: the days of one year, for the year page and the sheets of the yearly achievements.
import { useQuery } from '@tanstack/react-query';
import { loadElurikkusObserver } from '@/lib/elurikkusObserver';
import { fetchYear, isReading, type PesakastData } from './pesakastData';

export function useYearDetails(data: PesakastData, year: number) {
  const asks = data.records > 0 && !isReading(data); // the numbers still grow while the history is being read
  const { data: details, isLoadingError, refetch } = useQuery({
    queryKey: ['pesakast-year', loadElurikkusObserver(), data.updatedAt, data.records, year], queryFn: () => fetchYear(year), enabled: asks, staleTime: 60 * 60_000, retry: 1,
  });
  return { asks, details, isLoadingError, refetch };
}
