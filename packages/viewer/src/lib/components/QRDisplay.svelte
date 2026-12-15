<script lang="ts">
	import Button from '$lib/components/ui/Button.svelte';

	interface Props {
		shortUrl: string;
		permanentUrl: string;
		cairnTitle: string;
	}

	let { shortUrl, permanentUrl, cairnTitle }: Props = $props();

	let linkMode = $state<'short' | 'permanent'>('short');
	let downloadSize = $state<number>(512);
	let copied = $state(false);

	const activeUrl = $derived(linkMode === 'short' ? shortUrl : permanentUrl);
	const qrPreviewSrc = $derived(
		`/api/qr?url=${encodeURIComponent(activeUrl)}&format=svg&size=512`
	);
	const svgDownloadHref = $derived(
		`/api/qr?url=${encodeURIComponent(activeUrl)}&format=svg&size=${downloadSize}`
	);
	const pngDownloadHref = $derived(
		`/api/qr?url=${encodeURIComponent(activeUrl)}&format=png&size=${downloadSize}`
	);

	const safeFileSlug = $derived(
		cairnTitle
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, '-')
			.replace(/^-|-$/g, '') || 'cairn'
	);

	async function handleCopy() {
		try {
			await navigator.clipboard.writeText(activeUrl);
			copied = true;
			setTimeout(() => {
				copied = false;
			}, 2000);
		} catch {
			// clipboard unavailable
		}
	}
</script>

<div class="qr-card">
	<!-- Link mode toggle -->
	<div class="mode-toggle" role="tablist" aria-label="Link format">
		<button
			type="button"
			role="tab"
			aria-selected={linkMode === 'short'}
			class="mode-btn"
			class:mode-btn-active={linkMode === 'short'}
			onclick={() => (linkMode = 'short')}
		>
			Compact short link
		</button>
		<button
			type="button"
			role="tab"
			aria-selected={linkMode === 'permanent'}
			class="mode-btn"
			class:mode-btn-active={linkMode === 'permanent'}
			onclick={() => (linkMode = 'permanent')}
		>
			Permanent DID link
		</button>
	</div>

	<p class="mode-hint">
		{#if linkMode === 'short'}
			Best for printing and NFC tags — resolves your current handle automatically even if your
			handle changes.
		{:else}
			Direct permanent link anchored to your immutable ATProto DID.
		{/if}
	</p>

	<!-- URL box + Copy -->
	<div class="url-row">
		<code class="url-code">{activeUrl}</code>
		<Button type="button" variant="secondary" size="sm" onclick={handleCopy}>
			{copied ? 'Copied ✓' : 'Copy URL'}
		</Button>
	</div>

	<!-- QR preview -->
	<div class="qr-frame">
		<img
			src={qrPreviewSrc}
			alt={`QR code for ${cairnTitle}`}
			class="qr-image"
			width="280"
			height="280"
		/>
	</div>

	<!-- Size picker & Download buttons -->
	<div class="download-controls">
		<div class="size-picker">
			<span class="meta">Size</span>
			{#each [256, 512, 1024] as size (size)}
				<button
					type="button"
					class="size-btn"
					class:size-btn-active={downloadSize === size}
					onclick={() => (downloadSize = size)}
				>
					{size}px
				</button>
			{/each}
		</div>

		<div class="download-actions">
			<a
				href={svgDownloadHref}
				download={`${safeFileSlug}-qr.svg`}
				class="download-link"
			>
				Download SVG
			</a>
			<a
				href={pngDownloadHref}
				download={`${safeFileSlug}-qr-${downloadSize}.png`}
				class="download-link"
			>
				Download PNG
			</a>
		</div>
	</div>

	<!-- NFC writing instructions -->
	<section class="nfc-box" aria-label="NFC tag instructions">
		<h2 class="nfc-title">Writing an NFC tag</h2>
		<p class="nfc-body">
			Place this cairn in the physical world with an NTAG215 or NTAG216 sticker or token:
		</p>
		<ol class="nfc-steps">
			<li>Copy the <strong>Compact short link</strong> above (fits easily on any NFC tag).</li>
			<li>
				Open an NFC writer app (such as NFC Tools on iOS or Android) and choose
				<strong>Write → Add a record → URL / URI</strong>.
			</li>
			<li>Paste the URL as a single NDEF URI record and tap your tag to write.</li>
		</ol>
	</section>
</div>

<style>
	.qr-card {
		display: flex;
		flex-direction: column;
		gap: var(--space-6);
		padding: var(--space-6);
		background: var(--color-bg-subtle);
		border: 1px solid var(--color-bg-deep);
	}

	.mode-toggle {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--space-2);
	}

	.mode-btn {
		padding: var(--space-2) var(--space-3);
		background: var(--color-bg);
		border: 1px solid var(--color-bg-deep);
		color: var(--color-text-muted);
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		cursor: pointer;
		transition: all var(--transition-fast);
	}

	.mode-btn:hover {
		color: var(--color-text);
		border-color: var(--color-accent);
	}

	.mode-btn-active {
		color: var(--color-text);
		border-color: var(--color-accent);
		background: color-mix(in srgb, var(--color-accent) 14%, var(--color-bg));
	}

	.mode-hint {
		margin: calc(-1 * var(--space-3)) 0 0;
		font-size: var(--text-sm);
		color: var(--color-text-muted);
	}

	.url-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-3);
		padding: var(--space-3);
		background: var(--color-bg);
		border: 1px solid var(--color-bg-deep);
	}

	.url-code {
		flex: 1;
		min-width: 0;
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		color: var(--color-text);
		word-break: break-all;
	}

	.qr-frame {
		display: flex;
		align-items: center;
		justify-content: center;
		padding: var(--space-6);
		background: #fafaf7;
		border: 1px solid var(--color-bg-deep);
	}

	.qr-image {
		width: 100%;
		max-width: 280px;
		height: auto;
		display: block;
	}

	.download-controls {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
	}

	.size-picker {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		flex-wrap: wrap;
	}

	.size-btn {
		padding: var(--space-1) var(--space-3);
		background: transparent;
		border: 1px solid var(--color-bg-deep);
		color: var(--color-text-muted);
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		cursor: pointer;
	}

	.size-btn-active {
		color: var(--color-text);
		border-color: var(--color-accent);
	}

	.download-actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-3);
	}

	.download-link {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		padding: var(--space-2) var(--space-4);
		border: 1px solid var(--color-accent);
		color: var(--color-text);
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		letter-spacing: 0.03em;
		text-decoration: none;
		transition: background-color var(--transition-fast);
	}

	.download-link:hover {
		background: color-mix(in srgb, var(--color-accent) 16%, transparent);
		color: var(--color-text);
	}

	.nfc-box {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
		padding-top: var(--space-4);
		border-top: 1px solid var(--color-bg-deep);
	}

	.nfc-title {
		font-size: var(--text-base);
		color: var(--color-text);
		margin: 0;
	}

	.nfc-body {
		margin: 0;
		font-size: var(--text-sm);
		color: var(--color-text-muted);
	}

	.nfc-steps {
		margin: var(--space-1) 0 0;
		padding-left: var(--space-6);
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
		font-size: var(--text-sm);
		color: var(--color-text-muted);
	}
</style>
