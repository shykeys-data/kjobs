import { useEffect, useRef } from 'react';
import { useMatches, useRouteLoaderData } from 'react-router';
import type { loader as rootLoader } from '../root';
import { useUi } from '../lib/i18n';

declare global {
  interface Window {
    adsbygoogle?: unknown[];
  }
}

/**
 * AdSense settings when this page may carry ads, otherwise null. A page opts in by returning
 * `adsOk: true` from its loader: home, guides, the jobs report, city pages, country pages open to
 * Google, and job pages with the full description. Contact, policy, form, search, company, alert and
 * error pages stay free of ad code (Google: no ads on screens without publisher content).
 */
export function useAds() {
  const root = useRouteLoaderData<typeof rootLoader>('root');
  const matches = useMatches();
  const page = matches[matches.length - 1]?.loaderData as { adsOk?: boolean } | undefined;
  return root?.ads && page?.adsOk === true ? root.ads : null;
}

/**
 * One AdSense unit. Shows nothing until the publisher ID and this placement's unit ID are set.
 * The box keeps its height before the ad loads so the page doesn't jump.
 */
export function AdSlot({ placement }: { placement: 'list' | 'job' }) {
  const ads = useAds();
  const slot = ads ? ads[placement] : null;
  const pushed = useRef(false);
  const ui = useUi();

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
    <aside className="ad-slot" aria-label={ui.ad}>
      <span className="ad-label">{ui.ad}</span>
      <ins className="adsbygoogle" style={{ display: 'block' }} data-ad-client={ads.client} data-ad-slot={slot} data-ad-format="auto" data-full-width-responsive="true" />
    </aside>
  );
}
