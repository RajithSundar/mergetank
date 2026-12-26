"use client";

import { useEffect, useRef } from "react";

/**
 * Lightweight IntersectionObserver wrapper for crisp frame-snapped pixel card
 * reveals below the fold. Respects prefers-reduced-motion automatically.
 */
export function PixelScrollSection({
  children,
  className = "",
  ariaLabel,
}: {
  children: React.ReactNode;
  className?: string;
  ariaLabel?: string;
}) {
  const ref = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const cards = Array.from(
      el.querySelectorAll<HTMLElement>(".surface-card, .pixel-panel-pink")
    );
    if (cards.length === 0) return;

    for (const card of cards) {
      card.style.opacity = "0";
      card.style.transform = "translateY(16px)";
      card.style.transition =
        "opacity 350ms steps(4), transform 350ms steps(4)";
    }

    const reveal = () => {
      cards.forEach((card, idx) => {
        card.style.transitionDelay = `${idx * 80}ms`;
        card.style.opacity = "1";
        card.style.transform = "translateY(0)";
      });
    };

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          reveal();
          observer.disconnect();
        }
      },
      { rootMargin: "0px 0px -15% 0px", threshold: 0.05 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <section ref={ref} aria-label={ariaLabel} className={className}>
      {children}
    </section>
  );
}
