import assert from "node:assert/strict";
import { test } from "node:test";
import { createSiteThemeCookie, DEFAULT_SITE_THEME, getSiteThemeVariables, parseSiteTheme, SITE_THEMES } from "@/lib/site-theme";

type RGB = [number, number, number];

function relativeLuminance([red, green, blue]: RGB): number {
  const linearize = (channel: number) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linearize(red) + 0.7152 * linearize(green) + 0.0722 * linearize(blue);
}

function contrastWithWhite(value: string): number {
  const color = value.split(" ").map(Number) as RGB;
  return 1.05 / (relativeLuminance(color) + 0.05);
}

test("site themes expose distinct palettes and a safe default for unknown values", () => {
  const ids = SITE_THEMES.map((theme) => theme.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(ids.length, 5);
  assert.ok(SITE_THEMES.every((theme) => theme.swatches.length === 4));
  assert.equal(parseSiteTheme("ocean"), "ocean");
  assert.equal(parseSiteTheme("sakura"), "sakura");
  assert.equal(getSiteThemeVariables("sakura")["--accent"], "244 114 182");
  assert.equal(parseSiteTheme("not-a-theme"), DEFAULT_SITE_THEME);
  assert.equal(parseSiteTheme(undefined), DEFAULT_SITE_THEME);
  assert.equal(getSiteThemeVariables("ocean")["--accent"], "56 189 248");
});

test("theme preferences persist in both secure preview and local development contexts", () => {
  assert.equal(
    createSiteThemeCookie("ocean", true),
    "site-theme=ocean; Path=/; Max-Age=31536000; Secure; SameSite=None; Partitioned",
  );
  assert.equal(
    createSiteThemeCookie("graphite", false),
    "site-theme=graphite; Path=/; Max-Age=31536000; SameSite=Lax",
  );
});

test("all theme button gradients preserve WCAG AA contrast for white labels", () => {
  for (const theme of SITE_THEMES) {
    for (const key of [
      "--theme-button-start",
      "--theme-button-mid",
      "--theme-button-end",
      "--theme-button-disabled-start",
      "--theme-button-disabled-mid",
      "--theme-button-disabled-end",
    ] as const) {
      assert.ok(contrastWithWhite(theme.variables[key]) >= 4.5, `${theme.name} ${key} falls below WCAG AA`);
    }
  }
});
