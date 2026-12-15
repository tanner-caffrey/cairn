import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import QRCode from 'qrcode';
import { Resvg } from '@cf-wasm/resvg';

const MIN_SIZE = 128;
const MAX_SIZE = 1024;
const DEFAULT_SIZE = 512;

function isAllowedQrTarget(targetUrl: string, requestOrigin: string): boolean {
	if (!targetUrl || targetUrl.length > 512) return false;
	try {
		const parsed = new URL(targetUrl);
		if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
		if (parsed.origin === 'https://cairn.garden') return true;
		if (parsed.origin === requestOrigin) return true;
		if (parsed.hostname.endsWith('.cairn.garden')) return true;
		if (parsed.hostname.endsWith('.workers.dev')) return true;
		if (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') return true;
		return false;
	} catch {
		return false;
	}
}

export const GET: RequestHandler = async ({ url }) => {
	const targetUrl = url.searchParams.get('url')?.trim() ?? '';
	const format = (url.searchParams.get('format') || 'svg').toLowerCase();
	const rawSize = Number.parseInt(url.searchParams.get('size') || String(DEFAULT_SIZE), 10);
	const size = Number.isFinite(rawSize)
		? Math.min(MAX_SIZE, Math.max(MIN_SIZE, rawSize))
		: DEFAULT_SIZE;

	if (!targetUrl) {
		return json({ error: 'URL is required' }, { status: 400 });
	}

	if (!isAllowedQrTarget(targetUrl, url.origin)) {
		return json({ error: 'Invalid cairn URL' }, { status: 400 });
	}

	if (format !== 'svg' && format !== 'png') {
		return json({ error: "Format must be 'svg' or 'png'" }, { status: 400 });
	}

	try {
		const svg = await QRCode.toString(targetUrl, {
			type: 'svg',
			width: size,
			margin: 2,
			color: {
				dark: '#000000',
				light: '#ffffff'
			}
		});

		if (format === 'svg') {
			return new Response(svg, {
				status: 200,
				headers: {
					'Content-Type': 'image/svg+xml; charset=utf-8',
					'Cache-Control': 'public, max-age=31536000, immutable'
				}
			});
		}

		// Render SVG to PNG via @cf-wasm/resvg (100% Cloudflare Workers safe)
		const resvg = await Resvg.async(svg, {
			fitTo: {
				mode: 'width',
				value: size
			},
			font: {
				loadSystemFonts: false
			}
		});
		const png = resvg.render().asPng();

		return new Response(png as unknown as BodyInit, {
			status: 200,
			headers: {
				'Content-Type': 'image/png',
				'Cache-Control': 'public, max-age=31536000, immutable'
			}
		});
	} catch (error) {
		console.error('QR generation error:', error);
		return json({ error: 'QR generation failed' }, { status: 500 });
	}
};
