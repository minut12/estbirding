// src/features/pesa/YearView.tsx
// P218h: one year of Pesakast: species per month, the best moments, first-ever species and the yearly achievements.
import { useState } from 'react';
import { useAvatars } from '@/features/finds/useBirdPictures';
import { AchievementRow } from './AchievementRow';
import { achievement, isWhole, YEAR_IDS, type Achievement, type PesakastData, type YearStory } from './pesakastData';
import { bestDayText, dateText, dayWhere, levelsText, monthsLabel, monthsText, MONTH_LETTERS, seenOnDaysText, showAllText, speciesText, T, tileName, yearStartText, yearText } from './pesakastTexts';
import { BirdPhoto, LEVEL_COLORS } from './PesakastArt';

const WOOD_FRAME = '#c79a5f';
const FEW = 6;

function Months({ months }: { months: readonly number[] }) {
  const most = Math.max(1, ...months);
  const best = months.indexOf(most);
  return (
    <div role="img" aria-label={monthsLabel(months)} className="mt-5 grid grid-cols-12 items-end gap-1.5">
      {months.map((n, i) => (
        <span key={i} className="flex min-w-0 flex-col items-center gap-1 text-[13px]">
          <b className={`tabular-nums ${i === best ? 'text-[#ffd34d]' : n ? undefined : 'text-[#c9a987]'}`}>{n || '\u2013'}</b>
          <span className="pk-month" style={{ height: n ? Math.max(6, (n / most) * 104) : 4, background: i === best ? '#ffd34d' : n ? '#57b277' : '#3d2514' }} />
          <span className="text-[#f0d8ac]">{MONTH_LETTERS[i]}</span>
        </span>
      ))}
    </div>
  );
}

function Moment({ src, title, text, more }: { src: string | undefined; title: string; text: string; more: string }) {
  return (
    <li className="pk-wood pk-moment">
      <BirdPhoto src={src} frame={WOOD_FRAME} />
      <span className="min-w-0">
        <span className="pk-font block text-[17px] text-[#ffd34d]">{title}</span>
        <b className="mt-1 block text-[16px] leading-tight">{text}</b>
        <span className="mt-1 block text-[14px] leading-snug text-[#f0d8ac]">{more}</span>
      </span>
    </li>
  );
}

function Story({ data, story }: { data: PesakastData; story: YearStory }) {
  const avatars = useAvatars();
  const [all, setAll] = useState(false);
  const { best, first, bird, year } = story;
  const species = achievement(data, 'aastaliigid', year).value;
  const fresh = isWhole(data) ? story.fresh : [];
  const photo = (name: string | null) => (name ? avatars[name] : undefined);
  return (
    <>
      <div className="mt-3.5 grid gap-3 min-[901px]:grid-cols-[minmax(0,1fr)_380px]">
        <section className="pk-wood px-4 py-[18px] min-[901px]:px-6">
          <h2 className="pk-font text-[24px] text-[#ffd34d]">{T.birdYear}</h2>
          <p className="mt-2 text-[27px] font-bold leading-none">{speciesText(species)}</p>
          <p className="mt-2 text-[15px] leading-snug text-[#f0d8ac]">{yearText(data, year)}</p>
          <Months months={story.months} />
          {species > 0 && <p className="mt-3 text-[14px] text-[#f0d8ac]">{monthsText(story.months)}</p>}
        </section>
        <ul className="grid gap-3">
          {best && <Moment src={photo(best.bird)} title={T.bestDay} text={bestDayText(best.species)} more={dayWhere(best)} />}
          {bird && <Moment src={photo(bird.name)} title={T.yearBird} text={bird.name} more={seenOnDaysText(bird.days)} />}
          {first && isWhole(data) && <Moment src={photo(first.bird)} title={T.yearStart} text={yearStartText(first.species)} more={dayWhere(first)} />}
        </ul>
      </div>
      {fresh.length > 0 && (
        <section>
          <h2 className="pk-font mt-[26px] text-[24px]">{T.firstEver} <span className="text-[#ffd34d]">{fresh.length}</span></h2>
          <p className="mt-1.5 text-[15px] leading-snug text-[#cfe0d3]">{T.firstEverText}</p>
          <ul className="pk-photos">
            {(all ? fresh : fresh.slice(0, FEW)).map((f) => (
              <li key={f.name} className="pk-wood pk-card">
                <BirdPhoto src={photo(f.name)} frame={f.rare ? LEVEL_COLORS[3] : WOOD_FRAME} />
                <span className="mt-[18px] text-[15px] font-bold leading-tight">{f.name}</span>
                <span className="mt-1 text-[13px] text-[#f0d8ac]">{dateText(f.date)}</span>
              </li>
            ))}
          </ul>
          {fresh.length > FEW && (
            <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className="pk-dark mt-3 h-[46px] w-full text-[15px]">{all ? T.showLess : showAllText(fresh.length)}</button>
          )}
        </section>
      )}
    </>
  );
}

type YearViewProps = { data: PesakastData; year: number; onOpen: (a: Achievement) => void };

export function YearView({ data, year, onOpen }: YearViewProps) {
  const story = data.years.find((y) => y.year === year);
  const items = YEAR_IDS.map((id) => achievement(data, id, year));
  const got = items.reduce((n, a) => n + a.shown, 0);
  const all = items.reduce((n, a) => n + a.levels.length, 0);
  return (
    <>
      {story ? <Story key={year} data={data} story={story} /> : data.years.length > 0 && <p className="mt-3.5 text-center text-[15px]">{T.noYear}</p>}
      <section>
        <div className="mb-2.5 mt-[26px] flex items-baseline justify-between gap-3">
          <h2 className="pk-font text-[24px]">{T.yearly}</h2>
          <span className="text-[14px] text-[#cfe0d3]">{levelsText(got, all)}</span>
        </div>
        <div className="grid gap-2.5 min-[720px]:grid-cols-2">
          {items.map((a) => <AchievementRow key={a.id} a={a} title={tileName(a.id).replace('\u00ad', '')} over={year < data.year} onOpen={onOpen} />)}
        </div>
      </section>
    </>
  );
}
