import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      // Keep Tailwind's built-in cyan scale; components use cyan-{shade} utilities.
      colors: {
        ink: "rgb(var(--ink) / <alpha-value>)",
        panel: "rgb(var(--panel) / <alpha-value>)",
        panelSoft: "rgb(var(--panel-soft) / <alpha-value>)",
        accent: "rgb(var(--accent) / <alpha-value>)",
      },
      boxShadow: {
        soft: "0 18px 55px rgba(0, 0, 0, 0.26)",
        glow: "0 0 30px rgba(167, 139, 250, 0.18)",
      },
      backgroundImage: {
        "hero-grid": "linear-gradient(rgba(148,163,184,.05) 1px, transparent 1px), linear-gradient(90deg, rgba(148,163,184,.05) 1px, transparent 1px)",
      },
      keyframes: {
        "aurora-drift": {
          "0%, 100%": { transform: "translate3d(-3%, -2%, 0) scale(1) rotate(0deg)" },
          "50%": { transform: "translate3d(4%, 3%, 0) scale(1.08) rotate(5deg)" },
        },
        "float-slow": {
          "0%, 100%": { transform: "translateY(0)" },
          "50%": { transform: "translateY(-8px)" },
        },
      },
      animation: {
        "aurora-drift": "aurora-drift 18s ease-in-out infinite",
        "float-slow": "float-slow 6s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};

export default config;
