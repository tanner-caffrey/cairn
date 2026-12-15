import type { ThemeConfig } from '@cairn-garden/sdk';

/**
 * Supported preset theme identifiers
 */
export type ThemePreset = NonNullable<ThemeConfig['preset']> | 'hearth';

/**
 * Resolved theme with all values filled in (no preset reference)
 */
export interface ResolvedTheme {
	backgroundColor: string;
	textColor: string;
	accentColor: string;
	fontFamily: 'sans' | 'serif' | 'mono';
}

/**
 * Font stacks for each font family option
 */
export const FONT_STACKS: Record<ResolvedTheme['fontFamily'], string> = {
	sans: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
	serif: '"Libre Baskerville", Georgia, "Times New Roman", serif',
	mono: '"Geist Mono", ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, monospace'
};

/**
 * Preset theme definitions
 */
export const PRESET_THEMES: Record<ThemePreset, ResolvedTheme> = {
	'trail-dark': {
		backgroundColor: '#1E2A21',
		textColor: '#E8DCC8',
		accentColor: '#A08060',
		fontFamily: 'mono'
	},
	hearth: {
		backgroundColor: '#2C231E',
		textColor: '#E8DCC8',
		accentColor: '#A08060',
		fontFamily: 'mono'
	},
	'quiet-light': {
		backgroundColor: '#FAFAF7',
		textColor: '#2A2A26',
		accentColor: '#8A8478',
		fontFamily: 'sans'
	},
	twilight: {
		backgroundColor: '#1a1a2e',
		textColor: '#b8b8d8',
		accentColor: '#4a4a8a',
		fontFamily: 'serif'
	},
	forest: {
		backgroundColor: '#0a2a1a',
		textColor: '#a8d8b8',
		accentColor: '#2a6a4a',
		fontFamily: 'serif'
	}
};

/**
 * Preset metadata for display in theme picker
 */
export const PRESET_METADATA: Record<ThemePreset, { label: string; description: string }> = {
	'trail-dark': {
		label: 'Trail Dark',
		description: 'Moss & Stone'
	},
	hearth: {
		label: 'Hearth',
		description: 'Firelight on stone'
	},
	'quiet-light': {
		label: 'Quiet Light',
		description: 'Soft and understated'
	},
	twilight: {
		label: 'Twilight',
		description: 'Deep evening hues'
	},
	forest: {
		label: 'Forest',
		description: 'Deep greens, earthy'
	}
};

const DEFAULT_THEME = PRESET_THEMES['trail-dark'];

/**
 * Resolve a ThemeConfig to a complete ResolvedTheme
 */
export function resolveTheme(theme?: ThemeConfig): ResolvedTheme {
	if (!theme) {
		return DEFAULT_THEME;
	}

	const base =
		theme.preset && theme.preset in PRESET_THEMES
			? PRESET_THEMES[theme.preset as ThemePreset]
			: DEFAULT_THEME;

	return {
		backgroundColor: theme.backgroundColor || base.backgroundColor,
		textColor: theme.textColor || base.textColor,
		accentColor: theme.accentColor || base.accentColor,
		fontFamily: theme.fontFamily || base.fontFamily
	};
}

/**
 * Generate CSS custom property map for a cairn theme
 */
export function getThemeStyles(theme?: ThemeConfig): Record<string, string> {
	const resolved = resolveTheme(theme);

	return {
		'--cairn-bg': resolved.backgroundColor,
		'--cairn-text': resolved.textColor,
		'--cairn-accent': resolved.accentColor,
		'--cairn-font': FONT_STACKS[resolved.fontFamily]
	};
}

/**
 * Generate inline CSS style string for Svelte `style={getThemeStyleString(theme)}`
 */
export function getThemeStyleString(theme?: ThemeConfig): string {
	return Object.entries(getThemeStyles(theme))
		.map(([k, v]) => `${k}: ${v}`)
		.join('; ');
}
