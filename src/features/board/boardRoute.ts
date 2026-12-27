// src/features/board/boardRoute.ts
// P226d: /ideed/<id> is one idea or bug as a layer over the app. The list is a step in Pesa.
export function boardRoute(pathname: string): string | null {
  return /^\/ideed\/([^/]+)\/?$/.exec(pathname)?.[1] ?? null;
}
export const itemPath = (id: string): string => `/ideed/${id}`;
