// src/features/finds/useVisibleArea.ts
// P219c: the phone keyboard covers the page instead of making it shorter. Calls `fit` with the part that stays visible.
import { useEffect, useRef } from 'react';

export type VisibleArea = { readonly top: number; readonly height: number; /** Covered at the bottom. */ readonly covered: number };

export function useVisibleArea(fit: (area: VisibleArea) => void): void {
  const latest = useRef(fit);
  latest.current = fit;
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const update = () => {
      if (vv.scale > 1.01) return; // zoomed in with two fingers, not a keyboard
      const covered = Math.max(0, document.documentElement.clientHeight - vv.offsetTop - vv.height);
      latest.current({ top: vv.offsetTop, height: vv.height, covered });
    };
    update();
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    return () => { vv.removeEventListener('resize', update); vv.removeEventListener('scroll', update); };
  }, []);
}
