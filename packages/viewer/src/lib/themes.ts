import type { ThemeConfig } from "@cairn-garden/sdk";

/**
 * Resolved theme with all values filled in (no preset reference)
 */
export interface ResolvedTheme {
  backgroundColor: string;
  textColor: string;
  accentColor: string;
  fontFamily: "sans" | "serif" | "mono";
}

/**
 * Font stacks for each font family option
 */
export const FONT_STACKS: Record<ResolvedTheme["fontFamily"], string> = {
  sans: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
  serif: 'Georgia, "Times New Roman", Times, serif',
  mono: 'ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, monospace',
};

/**
 * Preset theme definitions
 */
export const PRESET_THEMES: Record<NonNullable<ThemeConfig["preset"]>, ResolvedTheme> = {
  default: {
    backgroundColor: "#000000",
    textColor: "#ffffff",
    accentColor: "#888888",
    fontFamily: "mono",
  },
  light: {
    backgroundColor: "#ffffff",
    textColor: "#1a1a1a",
    accentColor: "#666666",
    fontFamily: "sans",
  },
  forest: {
    backgroundColor: "#1a2f1a",
    textColor: "#d4e6d4",
    accentColor: "#6b8e6b",
    fontFamily: "serif",
  },
  ocean: {
    backgroundColor: "#0d1b2a",
    textColor: "#e0e1dd",
    accentColor: "#778da9",
    fontFamily: "sans",
  },
  sunset: {
    backgroundColor: "#2d1b00",
    textColor: "#ffd6a5",
    accentColor: "#ff9f1c",
    fontFamily: "serif",
  },
  midnight: {
    backgroundColor: "#0a0a1a",
    textColor: "#e0e0ff",
    accentColor: "#6366f1",
    fontFamily: "mono",
  },
};

/**
 * Preset metadata for display in theme picker
 */
export const PRESET_METADATA: Record<
  NonNullable<ThemeConfig["preset"]>,
  { label: string; description: string }
> = {
  default: { label: "Default", description: "Classic dark monospace" },
  light: { label: "Light", description: "Clean and bright" },
  forest: { label: "Forest", description: "Deep greens, earthy" },
  ocean: { label: "Ocean", description: "Cool blues and grays" },
  sunset: { label: "Sunset", description: "Warm amber tones" },
  midnight: { label: "Midnight", description: "Deep purple, modern" },
};

/**
 * Resolve a ThemeConfig to a complete ResolvedTheme
 * Falls back to default values for any missing properties
 */
export function resolveTheme(theme?: ThemeConfig): ResolvedTheme {
  const defaultTheme = PRESET_THEMES.default;

  if (!theme) {
    return defaultTheme;
  }

  // If a preset is specified, use it as the base
  const base = theme.preset ? PRESET_THEMES[theme.preset] : defaultTheme;

  // Override with any custom values
  return {
    backgroundColor: theme.backgroundColor || base.backgroundColor,
    textColor: theme.textColor || base.textColor,
    accentColor: theme.accentColor || base.accentColor,
    fontFamily: theme.fontFamily || base.fontFamily,
  };
}

/**
 * Generate CSS custom property style object for a theme
 */
export function getThemeStyles(theme?: ThemeConfig): React.CSSProperties {
  const resolved = resolveTheme(theme);

  return {
    "--cairn-bg": resolved.backgroundColor,
    "--cairn-text": resolved.textColor,
    "--cairn-accent": resolved.accentColor,
    "--cairn-font": FONT_STACKS[resolved.fontFamily],
  } as React.CSSProperties;
}
