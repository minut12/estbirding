// src/features/pesa/usePesakast.ts
// P218d: loads Pesakast, asks again while the server reads the history from Elurikkus, and claims levels.
import { useCallback, useEffect, useRef, useState } from 'react';
import { ELURIKKUS_OBSERVER_SAVED_EVENT, loadElurikkusObserver } from '@/lib/elurikkusObserver';
import {
  claimPesakast, deleteOwnBird, fetchPesakast, hasClaim, isReading, PesakastError, saveOwnBirds, waitingEggs, withClaims,
  type Achievement, type Claim, type OwnBird, type PesakastData,
} from './pesakastData';

const POLL_MS = 4000;
const MAX_POLLS = 45; // about three minutes, then the page offers a retry
const LONG_POLL_MS = 30_000; // a long history is read by the server on its own, so the page only looks how far it is
const MAX_MISSES = 3; // lost answers in a row while the history is being read

/** One answer and whose it is: the user and the observer name at the time of asking. */
type Loaded = { userId: string; name: string; data: PesakastData };
let cache: Loaded | null = null; // survives switching tabs, so the page opens at once

export type PesakastProblem = 'failed' | 'slow' | null;
export type PesakastStore = {
  data: PesakastData | null;
  problem: PesakastProblem;
  reload: () => void;
  /** Resolves only when the server has saved every level that was asked for. */
  claim: (a?: Achievement) => Promise<void>;
  /** Both resolve when the server has saved the change; the new numbers follow. */
  saveOwn: (birds: readonly OwnBird[]) => Promise<void>;
  deleteOwn: (name: string) => Promise<void>;
};

const cachedFor = (userId: string | null) =>
  cache && cache.userId === userId && cache.name === loadElurikkusObserver() ? cache : null;

/** userId null = not allowed or not on screen: nothing is asked. */
export function usePesakast(userId: string | null): PesakastStore {
  const [loaded, setLoaded] = useState<Loaded | null>(() => cachedFor(userId));
  const [problem, setProblem] = useState<PesakastProblem>(null);
  const [round, setRound] = useState(0); // a new round starts the questions again
  const seq = useRef(0); // an answer older than the latest question is dropped
  const asking = useRef(false);

  const reload = useCallback(() => setRound((n) => n + 1), []);

  // The account got a new observer name: an answer from before that is about the old one.
  useEffect(() => {
    if (!userId) return;
    const onSaved = () => { cache = null; reload(); };
    window.addEventListener(ELURIKKUS_OBSERVER_SAVED_EVENT, onSaved);
    return () => window.removeEventListener(ELURIKKUS_OBSERVER_SAVED_EVENT, onSaved);
  }, [userId, reload]);

  useEffect(() => {
    if (!userId) return;
    let timer = 0;
    let polls = 0;
    let misses = 0;
    let reading = false;
    let wait = POLL_MS;
    setLoaded(cachedFor(userId));
    setProblem(null);
    const ask = async () => {
      const mine = ++seq.current;
      const name = loadElurikkusObserver();
      asking.current = true;
      try {
        const data = await fetchPesakast();
        if (mine !== seq.current) return;
        misses = 0;
        cache = { userId, name, data };
        setLoaded(cache);
        reading = isReading(data);
        if (reading) {
          wait = data.progress ? LONG_POLL_MS : POLL_MS;
          if (!data.progress) polls += 1;
          if (polls < MAX_POLLS) timer = window.setTimeout(ask, wait);
          else setProblem('slow');
        } else if (data.counting) {
          timer = window.setTimeout(ask, LONG_POLL_MS);
        }
      } catch {
        if (mine !== seq.current) return;
        misses += 1;
        if (reading && misses < MAX_MISSES) timer = window.setTimeout(ask, wait);
        else setProblem('failed');
      } finally {
        if (mine === seq.current) asking.current = false;
      }
    };
    void ask();
    return () => {
      seq.current += 1;
      asking.current = false;
      window.clearTimeout(timer);
    };
  }, [userId, round]);

  const claim = useCallback(async (a?: Achievement) => {
    if (!loaded) return;
    const wanted = a ? [a] : waitingEggs(loaded.data);
    let claims: Claim[];
    try {
      claims = await claimPesakast(a);
    } catch (e) {
      if (e instanceof PesakastError && e.kind === 'loading') reload(); // only asking moves the reading forward
      throw e;
    }
    const add = (l: Loaded | null) =>
      l && l.userId === loaded.userId && l.name === loaded.name ? { ...l, data: withClaims(l.data, claims) } : l;
    cache = add(cache);
    setLoaded(add);
    const saved = wanted.every((w) => hasClaim(claims, w));
    if (asking.current || !saved) reload(); // an answer on its way may still lack the new levels
    if (!saved) throw new PesakastError('changed', 'the server counts fewer levels now');
  }, [loaded, reload]);

  const withOwn = useCallback(async (change: Promise<OwnBird[]>) => {
    const own = await change;
    if (!loaded) return;
    const add = (l: Loaded | null) => (l && l.userId === loaded.userId && l.name === loaded.name ? { ...l, data: { ...l.data, own } } : l);
    cache = add(cache);
    setLoaded(add);
    reload();
  }, [loaded, reload]);
  const saveOwn = useCallback((birds: readonly OwnBird[]) => withOwn(saveOwnBirds(birds)), [withOwn]);
  const deleteOwn = useCallback((name: string) => withOwn(deleteOwnBird(name)), [withOwn]);

  return { saveOwn, deleteOwn, data: loaded && loaded.userId === userId ? loaded.data : null, problem, reload, claim };
}
