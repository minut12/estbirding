// src/features/finds/findsRoute.ts
// P219: /leiud is the list, /leid/<id> one find.
export type FindsRoute = { readonly view: 'list' } | { readonly view: 'find'; readonly id: string };

export function findsRoute(pathname: string): FindsRoute | null {
  if (/^\/leiud\/?$/.test(pathname)) return { view: 'list' };
  const m = /^\/leid\/([^/]+)\/?$/.exec(pathname);
  return m ? { view: 'find', id: m[1] } : null;
}
