// src/features/pesa/BirdCounts.tsx
// P218q: the sheets that count birds as numbers: all of them, the biggest day and one year.
import { useQuery } from '@tanstack/react-query';
import { loadElurikkusObserver } from '@/lib/elurikkusObserver';
import { ListNote } from './BirdGrid';
import { Numbers } from './Numbers';
import { fetchBirds, isReading, type Achievement, type BirdCounts, type PesakastData } from './pesakastData';
import { amount, dateText, longDate, MONTH_LETTERS, placesText, T, unitText } from './pesakastTexts';
import { Bars, ByYear, Ranked, Sub, Title, toNext } from './StoryParts';

type Props = { data: PesakastData; a: Achievement; /** A past year. */ over?: boolean };
type LoadedProps = Props & { birds: BirdCounts };

const MonthBars = ({ months }: { months: readonly number[] }) => <Bars height={90} items={months.map((n, i) => ({ key: String(i), n, label: [MONTH_LETTERS[i]] }))} />;

function AllBirds({ data, a, birds }: LoadedProps) {
  return (
    <>
      <Numbers items={[[a.value, unitText(a.value, a.id)], birds.records > 0 && [Math.max(1, Math.round(birds.birds / birds.records)), T.perRecord], toNext(a)]} />
      {birds.species.length > 0 && <><Title>{T.mostBirds}</Title><Ranked items={birds.species.map((s) => ({ name: s.name, more: amount(s.times, 'vaatlused'), n: s.n }))} /></>}
      <Title>{T.birdsMove}</Title><Sub>{T.birdsMoveText}</Sub><MonthBars months={birds.months} />
      <ByYear data={data} id="aastaisendid" />
    </>
  );
}

function BiggestDay({ a, birds: { days, dayBirds } }: LoadedProps) {
  const [best, ...others] = days;
  if (!best) return null;
  const where = placesText(best.counties);
  return (
    <>
      <p className="mt-4 text-center"><span className="pk-font block text-[19px] text-[#7fe6cd]">{T.recordDay}</span><b className="mt-1 block text-[25px] leading-tight">{longDate(best.date)}</b>{where && <span className="mt-1 block text-[15px] text-[#f0d8ac]">{where}</span>}</p>
      <Numbers items={[[best.n, unitText(best.n, a.id)], best.species > 0 && [best.species, unitText(best.species, 'liigid')], toNext(a)]} />
      {dayBirds.length > 0 && <><Title>{T.whoWasThere}</Title><Ranked items={dayBirds.map((s) => ({ name: s.name, more: '', n: s.n }))} /></>}
      {others.length > 0 && <><Title>{T.otherBigDays}</Title><Ranked items={others.map((d) => ({ name: dateText(d.date), more: placesText(d.counties), n: d.n }))} /></>}
    </>
  );
}

function YearBirds({ data, a, over, birds }: LoadedProps) {
  const best = birds.days[0];
  return (
    <>
      <Numbers items={[[a.value, unitText(a.value, a.id)], !!best && [best.n, T.onBestDay], !over && toNext(a)]} />
      <Title>{T.birdMonths}</Title><MonthBars months={birds.months} />
      {birds.species.length > 0 && <><Title>{T.yearCrowds}</Title><Ranked items={birds.species.map((s) => ({ name: s.name, more: '', n: s.n }))} /></>}
      <ByYear data={data} id="aastaisendid" />
    </>
  );
}

export function BirdCountStory(props: Props) {
  const { data, a } = props;
  const asks = data.records > 0 && !isReading(data); // the numbers still grow while the history is being read
  const { data: birds, isLoadingError, refetch } = useQuery({
    queryKey: ['pesakast-birds', loadElurikkusObserver(), data.updatedAt, data.records, a.period], queryFn: () => fetchBirds(a.period), enabled: asks, staleTime: 60 * 60_000, retry: 1,
  });
  if (!asks) return null;
  if (!birds) return <ListNote failed={isLoadingError} loading={T.hubReading} problem={T.hubFailed} onRetry={() => { void refetch(); }} />;
  if (a.period) return <YearBirds {...props} birds={birds} />;
  return a.id === 'isendipaev' ? <BiggestDay {...props} birds={birds} /> : <AllBirds {...props} birds={birds} />;
}
