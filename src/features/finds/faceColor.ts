// src/features/finds/faceColor.ts
const FACES = ['#8fd694', '#ffc76b', '#8ecbff', '#f5a3c7', '#c9b6ff', '#7fe0d0'] as const;

export const faceColor = (name: string): string =>
  FACES[[...name].reduce((n, c) => (n * 31 + (c.codePointAt(0) ?? 0)) % 9973, 7) % FACES.length];
