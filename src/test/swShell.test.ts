import { Blob as NodeBlob } from 'node:buffer';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

// P215: public/sw.js runs in a node vm with small fakes, and gets navigate fetch events.
const SW_CODE = readFileSync(resolve(process.cwd(), 'public/sw.js'), 'utf8');
const ORIGIN = 'https://app.test';
const CACHE_NAME = 'estbirding-t1';
const OLD_JS = '/assets/index-old.js';
const NEW_JS = '/assets/index-new.js';
const NEW_CSS = '/assets/index-new.css';
const OLD_SHELL = `<script src="${OLD_JS}"></script>`;
const NEW_SHELL = `<link href="${NEW_CSS}"><script src="${NEW_JS}"></script>`;

type Keyed = string | { url: string };
type FetchFake = (path: string) => Promise<Response>;
interface NavigateEvent {
  request: { method: string; url: string; mode: string; destination: string };
  respondWith: (res: Promise<Response>) => void;
  waitUntil: (work: Promise<unknown>) => void;
}

const pathOf = (key: Keyed): string => {
  const url = new URL(typeof key === 'string' ? key : key.url, ORIGIN);
  return url.pathname + url.search;
};
// jsdom replaces the global Blob with one that node's Response cannot read back.
class SwResponse extends Response {
  async blob(): Promise<Blob> {
    return new NodeBlob([await this.text()]) as unknown as Blob;
  }
}
const html = (body: string) => new SwResponse(body, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
const script = (body: string) => new SwResponse(body, { headers: { 'Content-Type': 'application/javascript' } });
const never = () => new Promise<Response>(() => {});

class FakeCache {
  private readonly entries = new Map<string, Response>();
  async match(key: Keyed): Promise<Response | undefined> {
    return this.entries.get(pathOf(key))?.clone();
  }
  async put(key: Keyed, res: Response): Promise<void> {
    this.entries.set(pathOf(key), res);
  }
  async text(key: string): Promise<string | undefined> {
    return (await this.match(key))?.text();
  }
}

function startWorker(fetchFake: FetchFake) {
  const cache = new FakeCache();
  const listeners = new Map<string, (event: NavigateEvent) => void>();
  const context = {
    self: {
      location: new URL(`${ORIGIN}/sw.js?v=t1`),
      addEventListener: (type: string, fn: (event: NavigateEvent) => void) => { listeners.set(type, fn); },
    },
    caches: {
      open: async (name: string) => {
        if (name !== CACHE_NAME) throw new Error(`unexpected cache ${name}`);
        return cache;
      },
      match: (key: Keyed) => cache.match(key),
    },
    fetch: (key: Keyed) => fetchFake(pathOf(key)),
    URL, Response, setTimeout, clearTimeout,
  };
  runInNewContext(SW_CODE, context);

  const navigate = (path: string) => {
    const work: Promise<unknown>[] = [];
    let answer: Promise<Response> | undefined;
    listeners.get('fetch')?.({
      request: { method: 'GET', url: ORIGIN + path, mode: 'navigate', destination: 'document' },
      respondWith: (res) => { answer = res; },
      waitUntil: (p) => { work.push(p); },
    });
    if (!answer) throw new Error('the worker did not answer the navigation');
    return { body: answer.then((res) => res.text()), background: () => Promise.all(work) };
  };
  return { cache, navigate };
}

async function saveOldApp(cache: FakeCache) {
  await cache.put('/', html(OLD_SHELL));
  await cache.put(OLD_JS, script('old'));
}

/** Serves the new shell on every page address and `files` under /assets/. */
const network = (files: Record<string, () => Promise<Response>>): FetchFake => (path) =>
  files[path] ? files[path]() : Promise.resolve(html(NEW_SHELL));

describe('sw.js app shell (P215)', () => {
  it('a) answers with the saved shell while the network hangs', async () => {
    const { cache, navigate } = startWorker(never);
    await saveOldApp(cache);
    expect(await navigate('/').body).toBe(OLD_SHELL);
  }, 1000); // well under NET_TIMEOUT_MS

  it('b) replaces the saved shell only once the new asset files are saved', async () => {
    let releaseJs: (res: Response) => void = () => {};
    const slowJs = new Promise<Response>((done) => { releaseJs = done; });
    const { cache, navigate } = startWorker(network({
      [NEW_JS]: () => slowJs,
      [NEW_CSS]: async () => new SwResponse('css', { headers: { 'Content-Type': 'text/css' } }),
    }));
    await saveOldApp(cache);
    const nav = navigate('/');
    expect(await nav.body).toBe(OLD_SHELL);
    await expect.poll(() => cache.text(NEW_CSS)).toBe('css');
    expect(await cache.text('/')).toBe(OLD_SHELL);

    releaseJs(script('new'));
    await nav.background();
    expect(await cache.text(NEW_JS)).toBe('new');
    expect(await cache.text('/')).toBe(NEW_SHELL);
    expect(await navigate('/').body).toBe(NEW_SHELL);
  });

  it('c) keeps the old shell when an asset fails', async () => {
    const { cache, navigate } = startWorker(network({
      [NEW_JS]: async () => { throw new TypeError('offline'); },
      [NEW_CSS]: async () => script('css'),
    }));
    await saveOldApp(cache);
    const nav = navigate('/');
    expect(await nav.body).toBe(OLD_SHELL);
    await nav.background();
    expect(await cache.text('/')).toBe(OLD_SHELL);
  });

  it.each(['/?v=1', '/?reset=1'])('d) uses the network answer for %s', async (path) => {
    const { cache, navigate } = startWorker(network({}));
    await saveOldApp(cache);
    expect(await navigate(path).body).toBe(NEW_SHELL);
  });

  it('e) uses the network answer when no shell is saved', async () => {
    const { navigate } = startWorker(network({}));
    expect(await navigate('/').body).toBe(NEW_SHELL);
  });

  it('f) keeps the old shell and saves nothing when an asset is answered with HTML', async () => {
    const { cache, navigate } = startWorker(network({
      [NEW_JS]: async () => html(NEW_SHELL),
      [NEW_CSS]: async () => script('css'),
    }));
    await saveOldApp(cache);
    const nav = navigate('/');
    expect(await nav.body).toBe(OLD_SHELL);
    await nav.background();
    expect(await cache.text('/')).toBe(OLD_SHELL);
    expect(await cache.match(NEW_JS)).toBeUndefined();
  });

  it('g) uses the network answer when the bundle of the saved shell is missing', async () => {
    const { cache, navigate } = startWorker(network({}));
    await cache.put('/', html(OLD_SHELL));
    expect(await navigate('/').body).toBe(NEW_SHELL);
  });
});
