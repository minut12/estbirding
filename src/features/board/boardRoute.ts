// src/features/board/boardRoute.ts
// P226d: /ideed/<id> is one idea or bug as a layer over the app. The list is a step in Pesa.
export function boardRoute(pathname: string): string | null {
  return /^\/ideed\/([^/]+)\/?$/.exec(pathname)?.[1] ?? null;
}
/** The forms are pages of their own on a phone: /ideed/uus-idee and /ideed/uus-viga. */
export const NEW_PATHS = { idea: 'uus-idee', bug: 'uus-viga' } as const;
export const newKind = (id: string): 'idea' | 'bug' | null => (id === NEW_PATHS.idea ? 'idea' : id === NEW_PATHS.bug ? 'bug' : null);
export const itemPath = (id: string): string => `/ideed/${id}`;
