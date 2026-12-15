import { describe, it, expect } from 'vitest';
import { buildOgCardSvg, renderOgCardPng } from './og';

const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

describe('og card renderer (@cf-wasm/resvg)', () => {
	it('builds themed SVG markup and escapes XML special characters', () => {
		const svg = buildOgCardSvg({
			title: 'Moss & <Stone>',
			creator: '@pilgrim.test',
			description: 'A quiet place "among" the trees.',
			preset: 'hearth'
		});
		expect(svg).toContain('#2C231E');
		expect(svg).toContain('Moss &amp; &lt;Stone&gt;');
		expect(svg).toContain('by @pilgrim.test');
		expect(svg).not.toContain('<Stone>');
	});

	it('renders valid 1200x630 PNG bytes with real embedded text glyphs', async () => {
		const withText = await renderOgCardPng({
			title: 'Forest Shrine',
			creator: 'pilgrim.test',
			description: 'A quiet place among the digital trees.',
			preset: 'trail-dark'
		});

		expect(withText).toBeInstanceOf(Uint8Array);
		expect(withText.byteLength).toBeGreaterThan(10_000);
		expect(Array.from(withText.slice(0, 8))).toEqual(PNG_MAGIC);

		// Verify IHDR width (bytes 16..20) = 1200 and height (bytes 20..24) = 630
		const view = new DataView(withText.buffer, withText.byteOffset, withText.byteLength);
		expect(view.getUint32(16)).toBe(1200);
		expect(view.getUint32(20)).toBe(630);

		// Verify embedded font glyphs actually render distinct pixels vs different text
		const differentText = await renderOgCardPng({
			title: 'Memory Well',
			creator: 'fern.test',
			description: 'Warm light on stone.',
			preset: 'trail-dark'
		});
		expect(Buffer.compare(Buffer.from(withText), Buffer.from(differentText))).not.toBe(0);
	});
});
