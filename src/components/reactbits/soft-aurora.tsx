"use client";

import { useEffect, useState } from "react";
import { useReducedMotion } from "framer-motion";
import ReactBitsSoftAurora from "@/components/reactbits/soft-aurora-effect";
import { parseSiteTheme, SITE_THEMES, type SiteTheme } from "@/lib/site-theme";

/**
 * Brand-tuned wrapper around the official React Bits SoftAurora shader.
 * The CSS mesh remains visible when WebGL is unavailable.
 */
export function SoftAurora({ initialTheme }: { initialTheme: SiteTheme }) {
  const prefersReducedMotion = useReducedMotion() !== false;
  const [theme, setTheme] = useState<SiteTheme>(initialTheme);

  useEffect(() => {
    const updateTheme = () => setTheme(parseSiteTheme(document.documentElement.dataset.siteTheme));
    updateTheme();
    const observer = new MutationObserver(updateTheme);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-site-theme"] });
    return () => observer.disconnect();
  }, []);

  const activeTheme = SITE_THEMES.find((item) => item.id === theme) ?? SITE_THEMES[0];
  const [color1, color2] = activeTheme.auroraColors;

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <div className="surface-grid absolute inset-0 opacity-40" />
      <div className="site-aurora-mesh absolute -inset-20 blur-2xl" />
      <ReactBitsSoftAurora
        className="absolute inset-0 opacity-70 sm:opacity-85"
        speed={prefersReducedMotion ? 0 : 0.22}
        scale={1.55}
        brightness={0.9}
        color1={color1}
        color2={color2}
        noiseFrequency={1.4}
        noiseAmplitude={0.62}
        bandHeight={0.43}
        bandSpread={1.1}
        spectrum={0.48}
        tilt={-13}
        enableMouseInteraction={!prefersReducedMotion}
        mouseInfluence={0.16}
        clickPulse={!prefersReducedMotion}
        opacity={0.8}
      />
      <div className="absolute inset-0 bg-gradient-to-b from-ink/5 via-ink/25 to-ink" />
    </div>
  );
}
