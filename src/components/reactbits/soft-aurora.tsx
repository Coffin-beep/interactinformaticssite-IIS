"use client";

import { useReducedMotion } from "framer-motion";

export function SoftAurora() {
  const reduceMotion = useReducedMotion();
  const animation = reduceMotion ? "" : "animate-aurora-drift";

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <div className="surface-grid absolute inset-0 opacity-70" />
      <div className={`aurora-blob absolute -left-24 -top-20 h-[23rem] w-[23rem] rounded-full bg-violet-500/50 ${animation}`} />
      <div className={`aurora-blob absolute right-[-7rem] top-12 h-[20rem] w-[20rem] rounded-full bg-cyan-400/35 ${animation}`} style={{ animationDelay: "-7s" }} />
      <div className={`aurora-blob absolute bottom-[-14rem] left-[28%] h-[25rem] w-[25rem] rounded-full bg-fuchsia-500/30 ${animation}`} style={{ animationDelay: "-12s" }} />
      <div className="absolute inset-0 bg-gradient-to-b from-ink/15 via-ink/40 to-ink" />
    </div>
  );
}
