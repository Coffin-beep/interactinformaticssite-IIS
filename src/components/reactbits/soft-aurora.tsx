"use client";

import { useReducedMotion } from "framer-motion";
import ReactBitsSoftAurora from "@/components/reactbits/soft-aurora-effect";

/**
 * Brand-tuned wrapper around the official React Bits SoftAurora shader.
 * The CSS mesh remains visible when WebGL is unavailable.
 */
export function SoftAurora() {
  const prefersReducedMotion = useReducedMotion() !== false;

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <div className="surface-grid absolute inset-0 opacity-40" />
      <div className="absolute -inset-20 bg-[radial-gradient(ellipse_at_18%_24%,rgba(124,58,237,0.28),transparent_48%),radial-gradient(ellipse_at_80%_20%,rgba(34,211,238,0.20),transparent_42%),radial-gradient(ellipse_at_56%_75%,rgba(236,72,153,0.12),transparent_40%)] blur-2xl" />
      <ReactBitsSoftAurora
        className="absolute inset-0 opacity-70 sm:opacity-85"
        speed={prefersReducedMotion ? 0 : 0.22}
        scale={1.55}
        brightness={0.9}
        color1="#71e1f5"
        color2="#9b87ff"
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
