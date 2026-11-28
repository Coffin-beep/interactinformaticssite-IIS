import assert from "node:assert/strict";
import { test } from "node:test";
import { buttonClassName } from "@/components/ui/button";
import tailwindConfig from "../tailwind.config";

type RGB = readonly [number, number, number];

const white: RGB = [255, 255, 255];
const ink: RGB = [8, 11, 22];

function relativeLuminance([red, green, blue]: RGB) {
  const linearize = (channel: number) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };

  return 0.2126 * linearize(red) + 0.7152 * linearize(green) + 0.0722 * linearize(blue);
}

function contrastRatio(first: RGB, second: RGB) {
  const [lighter, darker] = [relativeLuminance(first), relativeLuminance(second)].sort((a, b) => b - a);
  return (lighter + 0.05) / (darker + 0.05);
}

function blend(foreground: RGB, background: RGB, opacity: number): RGB {
  return [
    Math.round(foreground[0] * opacity + background[0] * (1 - opacity)),
    Math.round(foreground[1] * opacity + background[1] * (1 - opacity)),
    Math.round(foreground[2] * opacity + background[2] * (1 - opacity)),
  ];
}

function brightness(color: RGB, factor: number): RGB {
  return [color[0] * factor, color[1] * factor, color[2] * factor];
}

test("the Tailwind theme does not override its built-in cyan shade palette", () => {
  const extendedColors = tailwindConfig.theme?.extend?.colors as Record<string, unknown> | undefined;
  assert.ok(extendedColors);
  assert.equal(extendedColors.cyan, undefined);
});

test("primary buttons keep readable white labels across rest, hover, active, and disabled states", () => {
  const classes = buttonClassName({ variant: "primary" });
  for (const expected of [
    "text-white",
    "from-cyan-700",
    "via-blue-700",
    "to-violet-700",
    "hover:brightness-105",
    "active:brightness-95",
    "disabled:from-cyan-800",
    "disabled:via-blue-800",
    "disabled:to-violet-800",
    "disabled:hover:brightness-100",
  ]) {
    assert.ok(classes.includes(expected), `missing ${expected}`);
  }
  assert.doesNotMatch(classes, /text-slate-950|disabled:opacity-/);

  const normalStops: RGB[] = [
    [14, 116, 144], // cyan-700
    [29, 78, 216], // blue-700
    [109, 40, 217], // violet-700
  ];
  const disabledStops: RGB[] = [
    [21, 94, 117], // cyan-800
    [30, 64, 175], // blue-800
    [91, 33, 182], // violet-800
  ];
  const states: Array<[string, RGB[]]> = [
    ["rest", normalStops],
    ["hover", normalStops.map((color) => brightness(color, 1.05))],
    ["active", normalStops.map((color) => brightness(color, 0.95))],
    ["disabled", disabledStops],
  ];

  for (const [state, stops] of states) {
    for (const stop of stops) {
      assert.ok(contrastRatio(white, stop) >= 4.5, `${state} contrast fell below WCAG AA`);
    }
  }
});

test("secondary and ghost labels stay high-contrast on hover and disabled states", () => {
  const secondary = buttonClassName({ variant: "secondary" });
  const ghost = buttonClassName({ variant: "ghost" });

  for (const expected of [
    "text-white",
    "bg-slate-950/35",
    "hover:bg-cyan-100/[.06]",
    "disabled:bg-slate-950/35",
    "disabled:text-slate-300",
    "disabled:hover:bg-slate-950/35",
    "disabled:hover:text-slate-300",
  ]) {
    assert.ok(secondary.includes(expected), `secondary is missing ${expected}`);
  }
  for (const expected of [
    "text-slate-300",
    "hover:bg-white/[.06]",
    "hover:text-white",
    "disabled:text-slate-400",
    "disabled:hover:bg-transparent",
    "disabled:hover:text-slate-400",
  ]) {
    assert.ok(ghost.includes(expected), `ghost is missing ${expected}`);
  }
  assert.doesNotMatch(secondary + ghost, /disabled:opacity-/);

  const slate950: RGB = [2, 6, 23];
  const cyan100: RGB = [207, 250, 254];
  const slate300: RGB = [203, 213, 225];
  const slate400: RGB = [148, 163, 184];
  const secondaryBackground = blend(slate950, ink, 0.35);
  const secondaryHoverBackground = blend(cyan100, ink, 0.06);
  const ghostHoverBackground = blend(white, ink, 0.06);

  for (const [label, foreground, background] of [
    ["secondary", white, secondaryBackground],
    ["secondary hover", white, secondaryHoverBackground],
    ["secondary disabled", slate300, secondaryBackground],
    ["ghost", slate300, ink],
    ["ghost hover", white, ghostHoverBackground],
    ["ghost disabled", slate400, ink],
  ] as const) {
    assert.ok(contrastRatio(foreground, background) >= 4.5, `${label} contrast fell below WCAG AA`);
  }
});
