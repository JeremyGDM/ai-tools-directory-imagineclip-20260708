'use client';

import { useEffect } from 'react';

/**
 * Adds `.is-visible` to every element matching `selector` as soon as it
 * crosses the viewport. Pair with `.reveal` utility for an opacity+translate
 * scroll-triggered fade-in.
 *
 * Designed to fail *open*: `.reveal` content starts hidden (opacity:0), so any
 * timing hiccup that prevents the observer from firing would otherwise leave
 * sections permanently blank. To guard against that we
 *   - re-observe nodes that mount/stream in after the initial pass,
 *   - never give up early when no nodes exist yet,
 *   - re-reveal on bfcache restore (`pageshow`), and
 *   - force-reveal anything still hidden after a short safety timeout.
 */
export function useReveal(selector = '.reveal') {
  useEffect(() => {
    if (typeof window === 'undefined') return;

    // No IntersectionObserver support → just show everything.
    if (!('IntersectionObserver' in window)) {
      document.querySelectorAll(selector).forEach((n) => n.classList.add('is-visible'));
      return;
    }

    const reveal = (el: Element) => {
      el.classList.add('is-visible');
      io.unobserve(el);
    };

    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) reveal(entry.target);
        }
      },
      // threshold 0: trigger on the first visible pixel so tall sections and
      // partial scrolls can't slip past a higher ratio.
      { rootMargin: '0px 0px -10% 0px', threshold: 0 },
    );

    const observeAll = () => {
      document.querySelectorAll(`${selector}:not(.is-visible)`).forEach((n) => io.observe(n));
    };

    observeAll();

    // Catch `.reveal` nodes that stream/hydrate in after the first pass.
    // Coalesce bursts of mutations (e.g. React re-renders) into one rAF pass.
    let scheduled = 0;
    const mo = new MutationObserver(() => {
      if (scheduled) return;
      scheduled = window.requestAnimationFrame(() => {
        scheduled = 0;
        observeAll();
      });
    });
    mo.observe(document.body, { childList: true, subtree: true });

    // bfcache restore: re-scan so a restored page never shows hidden content.
    const onPageShow = () => observeAll();
    window.addEventListener('pageshow', onPageShow);

    // Safety net: any not-yet-revealed node that is already at/above the fold
    // should be visible now — if the observer missed it, surface it. Nodes
    // genuinely below the fold stay hidden and keep their scroll-in animation.
    const safety = window.setTimeout(() => {
      const h = window.innerHeight || document.documentElement.clientHeight;
      document.querySelectorAll(`${selector}:not(.is-visible)`).forEach((el) => {
        if (el.getBoundingClientRect().top < h) reveal(el);
      });
    }, 1200);

    return () => {
      io.disconnect();
      mo.disconnect();
      window.removeEventListener('pageshow', onPageShow);
      window.clearTimeout(safety);
      if (scheduled) window.cancelAnimationFrame(scheduled);
    };
  }, [selector]);
}
