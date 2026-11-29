"use client";

import { useEffect, useState } from "react";

export type AuthWindowMode = "checking" | "embedded" | "standalone";

interface AuthWindowState {
  mode: AuthWindowMode;
  currentPath: string;
}

export function useAuthWindowMode(fallbackPath: string): AuthWindowState {
  const [state, setState] = useState<AuthWindowState>({ mode: "checking", currentPath: fallbackPath });

  useEffect(() => {
    let currentPath = fallbackPath;
    try {
      currentPath = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    } catch {
      // Keep the safe route provided by the page when browser location is unavailable.
    }

    setState({
      mode: window.self === window.top ? "standalone" : "embedded",
      currentPath,
    });
  }, [fallbackPath]);

  return state;
}
