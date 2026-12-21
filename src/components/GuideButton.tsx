// src/components/GuideButton.tsx
// P207c: "?" button on the Ulevaade, Uudised and Uritused tabs. Opens the shared guide
// (public/maps/shared/eb-guide.js, the same one the maps use) on the tab's own topic.
// The script loads on the first click only; premium hides the guide's "Premium" tags.
import { useCallback, useState, type MouseEvent } from 'react';

export type GuideTopic = 'core' | 'rand' | 'eu' | 'rl' | 'ulevaade' | 'uudised' | 'uritused' | 'app';

interface EbGuideApi {
  open: (topic: GuideTopic, opener?: HTMLElement | null) => void;
  close: () => void;
  isOpen: () => boolean;
  setPremium: (on: boolean) => void;
}

declare global {
  interface Window {
    EBGuide?: EbGuideApi;
  }
}

const GUIDE_SRC = '/maps/shared/eb-guide.js';
let guideLoad: Promise<EbGuideApi> | null = null;

function loadGuide(): Promise<EbGuideApi> {
  if (window.EBGuide) return Promise.resolve(window.EBGuide);
  if (!guideLoad) {
    guideLoad = new Promise<EbGuideApi>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = GUIDE_SRC;
      script.async = true;
      script.onload = () => (window.EBGuide ? resolve(window.EBGuide) : reject(new Error('EBGuide missing')));
      script.onerror = () => {
        guideLoad = null;
        reject(new Error('guide script failed to load'));
      };
      document.head.appendChild(script);
    });
  }
  return guideLoad;
}

interface GuideButtonProps {
  topic: GuideTopic;
  premium: boolean;
}

export function GuideButton({ topic, premium }: GuideButtonProps) {
  const [busy, setBusy] = useState(false);
  const onClick = useCallback((e: MouseEvent<HTMLButtonElement>) => {
    const opener = e.currentTarget;
    setBusy(true);
    loadGuide()
      .then((guide) => {
        guide.setPremium(premium);
        guide.open(topic, opener);
      })
      .catch(() => {
        /* offline and not cached yet: nothing to open */
      })
      .finally(() => setBusy(false));
  }, [topic, premium]);
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy}
      aria-label="Juhend"
      title="Juhend"
      className="ml-2 inline-flex h-7 w-7 items-center justify-center rounded-full border border-border bg-card align-middle text-sm font-bold text-primary hover:bg-muted disabled:opacity-60"
    >
      ?
    </button>
  );
}
