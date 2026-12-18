import { useEffect, useRef } from 'react';
import { useRouteLoaderData } from 'react-router';
import type { loader as rootLoader } from '../root';

declare global {
  interface Window {
    adsbygoogle?: unknown[];
  }
}

/**
 * One AdSense unit. Shows nothing until the publisher ID and this placement's unit ID are set.
 * The box keeps its height before the ad loads so the page doesn't jump.
 */
export function AdSlot({ placement }: { placement: 'list' | 'job' }) {
  const root = useRouteLoaderData<typeof rootLoader>('root');
  const ads = root?.ads;
  const slot = ads ? ads[placement] : null;
  const pushed = useRef(false);

  useEffect(() => {
    if (!ads || !slot || pushed.current) return;
    pushed.current = true;
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch {
      /* blocked by an ad blocker: leave the empty box */
    }
  }, [ads, slot]);

  if (!ads || !slot) return null;
  return (
    <aside className="ad-slot" aria-label="Advertisement">
      <span className="ad-label">Advertisement</span>
      <ins className="adsbygoogle" style={{ display: 'block' }} data-ad-client={ads.client} data-ad-slot={slot} data-ad-format="auto" data-full-width-responsive="true" />
    </aside>
  );
}
