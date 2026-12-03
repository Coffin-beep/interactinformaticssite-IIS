const commonVariables = {
  "--muted": "156 163 175",
  "--success": "74 222 128",
  "--danger": "251 113 133",
} as const;

export const SITE_THEMES = [
  {
    id: "aurora",
    name: "Сияние",
    description: "Ночной синий, циан и фиолетовый",
    swatches: ["#080b16", "#10162a", "#67e8f9", "#a78bfa"],
    auroraColors: ["#71e1f5", "#9b87ff"],
    variables: {
      ...commonVariables,
      "--ink": "8 11 22",
      "--panel": "16 22 42",
      "--panel-soft": "21 29 53",
      "--accent": "167 139 250",
      "--cyan": "103 232 249",
      "--theme-glow-one": "103 232 249",
      "--theme-glow-two": "124 58 237",
      "--theme-glow-three": "236 72 153",
      "--theme-focus": "103 232 249",
      "--theme-button-start": "14 116 144",
      "--theme-button-mid": "29 78 216",
      "--theme-button-end": "109 40 217",
      "--theme-button-disabled-start": "21 94 117",
      "--theme-button-disabled-mid": "30 64 175",
      "--theme-button-disabled-end": "91 33 182",
      "--theme-button-shadow": "59 130 246",
    },
  },
  {
    id: "ocean",
    name: "Океан",
    description: "Глубокая морская зелень и бирюза",
    swatches: ["#05121c", "#091e2b", "#2dd4bf", "#38bdf8"],
    auroraColors: ["#5eead4", "#38bdf8"],
    variables: {
      ...commonVariables,
      "--ink": "5 18 28",
      "--panel": "9 30 43",
      "--panel-soft": "15 43 59",
      "--accent": "56 189 248",
      "--cyan": "45 212 191",
      "--theme-glow-one": "45 212 191",
      "--theme-glow-two": "14 165 233",
      "--theme-glow-three": "8 145 178",
      "--theme-focus": "45 212 191",
      "--theme-button-start": "7 89 133",
      "--theme-button-mid": "15 118 110",
      "--theme-button-end": "21 94 117",
      "--theme-button-disabled-start": "8 68 102",
      "--theme-button-disabled-mid": "17 94 89",
      "--theme-button-disabled-end": "6 78 91",
      "--theme-button-shadow": "45 212 191",
    },
  },
  {
    id: "sunset",
    name: "Закат",
    description: "Тёплый графит, коралл и янтарь",
    swatches: ["#160b13", "#24141f", "#fb923c", "#fb7185"],
    auroraColors: ["#fdba74", "#fb7185"],
    variables: {
      ...commonVariables,
      "--ink": "22 11 19",
      "--panel": "36 20 31",
      "--panel-soft": "51 28 38",
      "--accent": "251 146 60",
      "--cyan": "251 113 133",
      "--theme-glow-one": "251 146 60",
      "--theme-glow-two": "244 63 94",
      "--theme-glow-three": "251 113 133",
      "--theme-focus": "251 146 60",
      "--theme-button-start": "159 18 57",
      "--theme-button-mid": "194 65 12",
      "--theme-button-end": "124 45 18",
      "--theme-button-disabled-start": "136 19 55",
      "--theme-button-disabled-mid": "154 52 18",
      "--theme-button-disabled-end": "124 45 18",
      "--theme-button-shadow": "251 146 60",
    },
  },
  {
    id: "graphite",
    name: "Графит",
    description: "Спокойные тёмные оттенки с лаймом",
    swatches: ["#0f1216", "#1a1f25", "#a3e635", "#86efac"],
    auroraColors: ["#a3e635", "#86efac"],
    variables: {
      ...commonVariables,
      "--ink": "15 18 22",
      "--panel": "26 31 37",
      "--panel-soft": "35 42 48",
      "--accent": "163 230 53",
      "--cyan": "134 239 172",
      "--theme-glow-one": "163 230 53",
      "--theme-glow-two": "16 185 129",
      "--theme-glow-three": "134 239 172",
      "--theme-focus": "163 230 53",
      "--theme-button-start": "63 98 18",
      "--theme-button-mid": "22 101 52",
      "--theme-button-end": "20 83 45",
      "--theme-button-disabled-start": "54 83 20",
      "--theme-button-disabled-mid": "20 83 45",
      "--theme-button-disabled-end": "5 46 22",
      "--theme-button-shadow": "163 230 53",
    },
  },
  {
    id: "sakura",
    name: "Сакура",
    description: "Сливовый фон с розовыми и лавандовыми акцентами",
    swatches: ["#120d18", "#22182d", "#f472b6", "#c4b5fd"],
    auroraColors: ["#f0abfc", "#fb7185"],
    variables: {
      ...commonVariables,
      "--ink": "18 13 24",
      "--panel": "34 24 45",
      "--panel-soft": "48 34 61",
      "--accent": "244 114 182",
      "--cyan": "196 181 253",
      "--theme-glow-one": "244 114 182",
      "--theme-glow-two": "168 85 247",
      "--theme-glow-three": "196 181 253",
      "--theme-focus": "244 114 182",
      "--theme-button-start": "131 24 67",
      "--theme-button-mid": "157 23 77",
      "--theme-button-end": "107 33 168",
      "--theme-button-disabled-start": "112 26 62",
      "--theme-button-disabled-mid": "122 31 88",
      "--theme-button-disabled-end": "76 29 105",
      "--theme-button-shadow": "244 114 182",
    },
  },
] as const;

export type SiteTheme = (typeof SITE_THEMES)[number]["id"];
export type SiteThemeVariables = Record<string, string>;
export const DEFAULT_SITE_THEME: SiteTheme = "aurora";

export function getSiteThemeVariables(theme: SiteTheme): SiteThemeVariables {
  return SITE_THEMES.find((item) => item.id === theme)?.variables ?? SITE_THEMES[0].variables;
}

export function parseSiteTheme(value: string | undefined): SiteTheme {
  return SITE_THEMES.find((theme) => theme.id === value)?.id ?? DEFAULT_SITE_THEME;
}

export function createSiteThemeCookie(theme: SiteTheme, secure: boolean): string {
  const base = `site-theme=${theme}; Path=/; Max-Age=31536000`;
  return secure
    ? `${base}; Secure; SameSite=None; Partitioned`
    : `${base}; SameSite=Lax`;
}
