// src/components/GuideButton.tsx
// P207c: "?" button on the Ulevaade, Harulduste leiud, Uudised, Uritused, Pesa and Ideed ja vead pages. Opens the shared guide
// (public/maps/shared/eb-guide.js, the same one the maps use) on the tab's own topic.
// The script loads on the first click only; premium hides the guide's "Premium" tags.
import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react';

export type GuideTopic = 'core' | 'rand' | 'eu' | 'rl' | 'ulevaade' | 'leiud' | 'uudised' | 'uritused' | 'pesa' | 'ideed' | 'app';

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
  const opened = useRef(false);
  useEffect(() => () => { if (opened.current) window.EBGuide?.close(); }, []); // the page under the guide is gone, for example after the phone's Back
  const onClick = useCallback((e: MouseEvent<HTMLButtonElement>) => {
    const opener = e.currentTarget;
    setBusy(true);
    loadGuide()
      .then((guide) => {
        guide.setPremium(premium);
        guide.open(topic, opener);
        opened.current = true;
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
      className="ml-2 inline-flex h-7 w-7 items-center justify-center rounded-full bg-primary/10 align-middle text-primary hover:bg-primary/20 disabled:opacity-60"
    >
      {/* P207f: bird with a "?" speech bubble, same as the maps' guide button */}
      <svg viewBox="0 0 24 24" width={18} height={18} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path fill="currentColor" stroke="none" d="M15.6 12.6l-1.9-.6c-.5-1.2-1.7-1.9-3-1.8-1.9.2-3.3 1.8-3.4 3.7L2.4 19.6l4.3-1.4c.9 1 2.3 1.6 3.7 1.5 2.9-.2 4.9-2.9 4.6-5.9z" />
        <path d="M14 2.5h7a1.5 1.5 0 0 1 1.5 1.5v4.4a1.5 1.5 0 0 1-1.5 1.5h-3.5l-2.3 2v-2H14a1.5 1.5 0 0 1-1.5-1.5V4a1.5 1.5 0 0 1 1.5-1.5z" />
        <path d="M16.2 5.1a1.3 1.3 0 1 1 1.9 1.1c-.4.2-.6.5-.6.9" strokeWidth={1.6} />
      </svg>
    </button>
  );
}
