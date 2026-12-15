import { Resvg } from '@cf-wasm/resvg';
import { getEmbeddedOgFonts } from './og-fonts';

export interface OgThemePalette {
	bg: string;
	text: string;
	accent: string;
	font: 'sans' | 'serif' | 'mono';
}

export interface OgCardParams {
	title?: string | null;
	creator?: string | null;
	description?: string | null;
	preset?: string | null;
	theme?: string | null;
	bg?: string | null;
	text?: string | null;
	accent?: string | null;
	font?: string | null;
}

export const OG_PRESETS: Record<string, OgThemePalette> = {
	'trail-dark': {
		bg: '#1E2A21',
		text: '#E8DCC8',
		accent: '#A08060',
		font: 'serif'
	},
	hearth: {
		bg: '#2C231E',
		text: '#E8DCC8',
		accent: '#A08060',
		font: 'serif'
	},
	'quiet-light': {
		bg: '#FAFAF7',
		text: '#2A2A26',
		accent: '#8A8478',
		font: 'sans'
	},
	twilight: {
		bg: '#1A1A2E',
		text: '#B8B8D8',
		accent: '#6B6BB0',
		font: 'serif'
	},
	forest: {
		bg: '#0A2A1A',
		text: '#A8D8B8',
		accent: '#4A8A6A',
		font: 'serif'
	}
};

const HEX_COLOR_RE = /^#?[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/;

function sanitizeHexColor(value: string | null | undefined, fallback: string): string {
	if (!value) return fallback;
	const trimmed = value.trim();
	if (!HEX_COLOR_RE.test(trimmed)) return fallback;
	return trimmed.startsWith('#') ? trimmed : `#${trimmed}`;
}

function escapeXml(input: string): string {
	return input
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&apos;');
}

function wrapText(text: string, maxCharsPerLine: number, maxLines: number): string[] {
	const words = text.split(/\s+/).filter(Boolean);
	if (words.length === 0) return [];
	const lines: string[] = [];
	let current = '';

	for (const word of words) {
		const candidate = current ? `${current} ${word}` : word;
		if (candidate.length <= maxCharsPerLine) {
			current = candidate;
		} else {
			if (current) lines.push(current);
			current = word;
			if (lines.length >= maxLines - 1) {
				break;
			}
		}
	}
	if (current && lines.length < maxLines) {
		lines.push(current);
	}
	// Truncate last line cleanly if original text had more words
	const consumed = lines.join(' ');
	if (consumed.length < text.length && lines.length > 0) {
		const last = lines[lines.length - 1];
		lines[lines.length - 1] =
			last.length > maxCharsPerLine - 3
				? `${last.slice(0, maxCharsPerLine - 3)}...`
				: `${last}...`;
	}
	return lines;
}

function resolveFontFamily(
	font: string | null | undefined,
	fallback: OgThemePalette['font']
): string {
	const chosen =
		font === 'sans' || font === 'serif' || font === 'mono' ? font : fallback;
	if (chosen === 'sans' || chosen === 'mono') return 'Liberation Sans Narrow';
	return 'Liberation Serif';
}

/**
 * Build the 1200x630 themed Cairn topographic-contour Open Graph card SVG.
 */
export function buildOgCardSvg(params: OgCardParams): string {
	const rawTitle = (params.title || 'Cairn').trim() || 'Cairn';
	const title = rawTitle.length > 80 ? `${rawTitle.slice(0, 77)}...` : rawTitle;
	const rawCreator = (params.creator || '').trim().replace(/^@/, '');
	const rawDescription = (params.description || '').trim();
	const description =
		rawDescription.length > 140
			? `${rawDescription.slice(0, 137)}...`
			: rawDescription;

	const presetKey = (params.preset || params.theme || 'trail-dark').toLowerCase();
	const base = OG_PRESETS[presetKey] || OG_PRESETS['trail-dark'];

	const bg = sanitizeHexColor(params.bg, base.bg);
	const text = sanitizeHexColor(params.text, base.text);
	const accent = sanitizeHexColor(params.accent, base.accent);
	const fontFamily = resolveFontFamily(params.font, base.font);

	const titleSize = title.length > 44 ? 50 : title.length > 26 ? 60 : 70;
	const titleMaxChars = title.length > 44 ? 32 : title.length > 26 ? 26 : 22;
	const titleLines = wrapText(title, titleMaxChars, 2);
	const descLines = description ? wrapText(description, 58, 3) : [];

	const titleStartY = descLines.length > 0 ? 255 : 300;
	const titleLineHeight = Math.round(titleSize * 1.18);
	const descStartY = titleStartY + titleLines.length * titleLineHeight + 22;

	const footerLeft = rawCreator
		? `by @${rawCreator}`
		: 'Digital shrine on ATProto';

	const titleMarkup = titleLines
		.map(
			(line, idx) =>
				`<text x="72" y="${titleStartY + idx * titleLineHeight}" fill="${text}" font-family="${fontFamily}" font-size="${titleSize}" font-weight="400">${escapeXml(line)}</text>`
		)
		.join('\n  ');

	const descMarkup = descLines
		.map(
			(line, idx) =>
				`<text x="72" y="${descStartY + idx * 36}" fill="${text}" fill-opacity="0.78" font-family="Liberation Sans Narrow" font-size="26">${escapeXml(line)}</text>`
		)
		.join('\n  ');

	return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="${bg}" />

  <!-- Topographic contour backdrop -->
  <g fill="none" stroke="${accent}" stroke-width="1.5" opacity="0.22">
    <ellipse cx="980" cy="140" rx="460" ry="280" transform="rotate(-14 980 140)" />
    <ellipse cx="980" cy="140" rx="390" ry="230" transform="rotate(-14 980 140)" />
    <ellipse cx="980" cy="140" rx="320" ry="185" transform="rotate(-14 980 140)" />
    <ellipse cx="980" cy="140" rx="250" ry="140" transform="rotate(-14 980 140)" />
    <ellipse cx="980" cy="140" rx="180" ry="98" transform="rotate(-14 980 140)" />
    <ellipse cx="980" cy="140" rx="110" ry="58" transform="rotate(-14 980 140)" />

    <ellipse cx="180" cy="560" rx="420" ry="250" transform="rotate(18 180 560)" />
    <ellipse cx="180" cy="560" rx="340" ry="198" transform="rotate(18 180 560)" />
    <ellipse cx="180" cy="560" rx="260" ry="148" transform="rotate(18 180 560)" />
    <ellipse cx="180" cy="560" rx="180" ry="100" transform="rotate(18 180 560)" />
    <ellipse cx="180" cy="560" rx="100" ry="54" transform="rotate(18 180 560)" />

    <ellipse cx="640" cy="340" rx="540" ry="310" opacity="0.55" />
  </g>

  <!-- Subtle inner border frame -->
  <rect x="24" y="24" width="1152" height="582" fill="none" stroke="${accent}" stroke-width="1" opacity="0.28" />

  <!-- Top header bar: stacked-stone emblem + CAIRN label -->
  <g transform="translate(72, 56)">
    <ellipse cx="16" cy="24" rx="11" ry="4" fill="${accent}" opacity="0.9" />
    <ellipse cx="16" cy="16.5" rx="8" ry="3.2" fill="${accent}" opacity="0.8" />
    <ellipse cx="16" cy="10" rx="4.5" ry="2.4" fill="${accent}" />
    <text x="48" y="23" fill="${accent}" font-family="Liberation Sans Narrow" font-size="22" letter-spacing="4">CAIRN</text>
  </g>
  <line x1="1008" y1="72" x2="1128" y2="72" stroke="${accent}" stroke-width="1" opacity="0.45" />

  <!-- Main title and description -->
  ${titleMarkup}
  ${descMarkup}

  <!-- Footer rule & attribution -->
  <line x1="72" y1="534" x2="1128" y2="534" stroke="${accent}" stroke-width="1" opacity="0.6" />
  <text x="72" y="574" fill="${accent}" font-family="Liberation Sans Narrow" font-size="24">${escapeXml(footerLeft)}</text>
  <text x="1128" y="574" text-anchor="end" fill="${text}" fill-opacity="0.7" font-family="Liberation Sans Narrow" font-size="24">cairn.garden</text>
</svg>`;
}

/**
 * Render a 1200x630 Cairn Open Graph card to PNG bytes using `@cf-wasm/resvg`
 * (compatible with Cloudflare Workers and Node/Vitest).
 */
export async function renderOgCardPng(
	params: OgCardParams,
	fontBuffers?: Uint8Array[]
): Promise<Uint8Array> {
	const svg = buildOgCardSvg(params);
	const buffers = fontBuffers?.length ? fontBuffers : getEmbeddedOgFonts();
	const resvg = await Resvg.async(svg, {
		fitTo: {
			mode: 'width',
			value: 1200
		},
		font: {
			fontBuffers: buffers,
			loadSystemFonts: false,
			defaultFontFamily: 'Liberation Serif'
		}
	});
	const rendered = resvg.render();
	return rendered.asPng();
}
