<script lang="ts">
	import type { PageData } from './$types';
	import { getBlobRefProxyUrl } from '$lib/blob';
	import { getThemeStyleString } from '$lib/themes';
	import NavBar from '$lib/components/ui/NavBar.svelte';
	import Button from '$lib/components/ui/Button.svelte';
	import Tag from '$lib/components/ui/Tag.svelte';
	import VisitFlow from '$lib/components/cairn/VisitFlow.svelte';
	import ModerationPanel from '$lib/components/cairn/ModerationPanel.svelte';
	import ReportModal from '$lib/components/cairn/ReportModal.svelte';

	let { data }: { data: PageData } = $props();

	let reportOpen = $state(false);

	const SYMBOL_META: Record<string, { icon: string; label: string }> = {
		stone: { icon: '●', label: 'Stone' },
		flower: { icon: '✿', label: 'Flower' },
		candle: { icon: '◉', label: 'Candle' },
		leaf: { icon: '❧', label: 'Leaf' }
	};

	function formatSymbol(symbol: string): { icon: string; label: string } {
		const key = symbol.toLowerCase();
		if (key in SYMBOL_META) return SYMBOL_META[key];
		return { icon: '✦', label: symbol.charAt(0).toUpperCase() + symbol.slice(1) };
	}

	function getSafeHttpsUrl(raw: unknown): { href: string; label: string } | null {
		if (typeof raw !== 'string') return null;
		const trimmed = raw.trim();
		if (!trimmed) return null;
		try {
			const parsed = new URL(trimmed);
			if (parsed.protocol !== 'https:') return null;
			const host = parsed.hostname.replace(/^www\./, '');
			const path = parsed.pathname === '/' ? '' : parsed.pathname;
			return { href: parsed.toString(), label: `${host}${path}`.slice(0, 80) };
		} catch {
			return null;
		}
	}

	function parseTokenContent(authorDid: string, content: Record<string, unknown> | undefined) {
		if (!content || typeof content !== 'object') {
			return {
				symbol: formatSymbol('stone'),
				text: null as string | null,
				imageUrl: null as string | null,
				imageAlt: 'Token image',
				link: null as { href: string; label: string } | null
			};
		}

		const rawSymbol =
			typeof content.symbol === 'string' && content.symbol.trim()
				? content.symbol.trim()
				: null;
		const rawText =
			typeof content.text === 'string' && content.text.trim() ? content.text.trim() : null;
		const rawBlob = (content.image ?? content.blob) as Record<string, unknown> | undefined;
		const imageUrl = rawBlob ? getBlobRefProxyUrl(authorDid, rawBlob) : null;
		const imageAlt =
			typeof content.alt === 'string' && content.alt.trim()
				? content.alt.trim()
				: 'Token image';
		const link = getSafeHttpsUrl(content.url ?? content.uri ?? content.href);
		const linkTitle =
			typeof content.title === 'string' && content.title.trim()
				? content.title.trim()
				: null;
		const hasAny = Boolean(rawSymbol || rawText || imageUrl || link);

		return {
			symbol: rawSymbol ? formatSymbol(rawSymbol) : !hasAny ? formatSymbol('stone') : null,
			text: rawText,
			imageUrl,
			imageAlt,
			link: link ? { href: link.href, label: linkTitle || link.label } : null
		};
	}

	const ogMeta = $derived.by(() => {
		if (data.status !== 'ok') {
			return {
				title: data.status === 'private-restricted' ? 'Private Circle Cairn | Cairn' : 'Cairn Unavailable | Cairn',
				description:
					data.status === 'private-restricted'
						? 'This cairn is an invite-only ATProto Circle.'
						: 'This cairn is unavailable on cairn.garden.',
				image: ''
			};
		}

		const { value } = data.cairn;
		const customImage = value.imagery
			? getBlobRefProxyUrl(data.creatorDid, value.imagery)
			: null;

		let ogImageUrl: string;
		if (customImage) {
			ogImageUrl = `${data.origin}${customImage}`;
		} else {
			const queryParts: string[] = [
				`title=${encodeURIComponent(value.title)}`,
				`creator=${encodeURIComponent(data.handle)}`
			];
			if (value.description) {
				queryParts.push(`description=${encodeURIComponent(value.description.slice(0, 140))}`);
			}
			if (value.theme?.preset) {
				queryParts.push(`preset=${encodeURIComponent(value.theme.preset)}`);
			}
			if (value.theme?.backgroundColor) {
				queryParts.push(`bg=${encodeURIComponent(value.theme.backgroundColor)}`);
			}
			if (value.theme?.textColor) {
				queryParts.push(`text=${encodeURIComponent(value.theme.textColor)}`);
			}
			if (value.theme?.accentColor) {
				queryParts.push(`accent=${encodeURIComponent(value.theme.accentColor)}`);
			}
			if (value.theme?.fontFamily) {
				queryParts.push(`font=${encodeURIComponent(value.theme.fontFamily)}`);
			}
			ogImageUrl = `${data.origin}/api/og?${queryParts.join('&')}`;
		}

		return {
			title: `${value.title} | Cairn`,
			description: value.description
				? value.description.slice(0, 200)
				: `A cairn by @${data.handle}`,
			image: ogImageUrl
		};
	});

	const encodedHandle = $derived(encodeURIComponent(data.handle));
	const encodedCairnName = $derived(encodeURIComponent(data.cairnName));
	const qrHref = $derived(`/c/${encodedHandle}/${encodedCairnName}/qr`);
	const settingsHref = $derived(`/c/${encodedHandle}/${encodedCairnName}/settings`);
</script>

<svelte:head>
	<title>{ogMeta.title}</title>
	<meta name="description" content={ogMeta.description} />
	<meta property="og:title" content={ogMeta.title} />
	<meta property="og:description" content={ogMeta.description} />
	<meta property="og:type" content="website" />
	{#if ogMeta.image}
		<meta property="og:image" content={ogMeta.image} />
		<meta property="og:image:width" content="1200" />
		<meta property="og:image:height" content="630" />
		<meta name="twitter:card" content="summary_large_image" />
		<meta name="twitter:image" content={ogMeta.image} />
	{/if}
</svelte:head>

{#if data.status === 'blocked'}
	<div class="page">
		<NavBar showNav session={data.session} />
		<main class="page-content">
			<section class="status-card">
				<span class="meta">UNAVAILABLE</span>
				<h1>This cairn is unavailable on cairn.garden</h1>
				<p class="status-desc">
					This cairn has been hidden from the cairn.garden viewer by site moderators.
				</p>
				<div class="status-actions">
					<Button href="/" variant="secondary">Return to the Trail</Button>
				</div>
			</section>
		</main>
	</div>
{:else if data.status === 'private-restricted'}
	<div class="page">
		<NavBar showNav session={data.session} />
		<main class="page-content">
			<section class="status-card">
				<span class="meta">PRIVATE CIRCLE CAIRN</span>
				<h1>Invite-only ATProto Space</h1>
				<p class="status-desc">
					This cairn belongs to a private Circle maintained by @{data.handle}. Only
					invited ATProto accounts can view it or leave tokens here.
				</p>
				<div class="status-actions">
					{#if !data.isLoggedIn}
						<Button href="/login" variant="primary">Sign in to check access</Button>
					{/if}
					<Button href="/" variant="secondary">Return to the Trail</Button>
				</div>
			</section>
		</main>
	</div>
{:else}
	{@const value = data.cairn.value}
	{@const themeStyle = getThemeStyleString(value.theme)}
	{@const imageryUrl = value.imagery ? getBlobRefProxyUrl(data.creatorDid, value.imagery) : null}
	{@const showShareLink = value.visibility === 'public' || data.isCreator}

	<div class="page cairn-themed" style={themeStyle}>
		<NavBar adaptive session={data.session}>
			{#snippet right()}
				<div class="nav-actions">
					{#if showShareLink}
						<Button href={qrHref} variant="ghost" size="sm">Share / QR</Button>
					{/if}
					{#if data.isCreator}
						<Button href={settingsHref} variant="ghost" size="sm">Settings</Button>
					{/if}
				</div>
			{/snippet}
		</NavBar>

		<main class="page-content">
			<article class="cairn">
				{#if data.blockedNotice}
					<div class="admin-banner">
						Admin preview: this cairn is currently hidden on the cairn.garden blocklist.
					</div>
				{/if}

				<!-- Header -->
				<header class="header">
					<div class="title-row">
						<h1 class="title">{value.title}</h1>
						{#if value.visibility === 'private'}
							<span class="visibility-badge">Circle</span>
						{:else if value.visibility === 'unlisted'}
							<span class="visibility-badge">Unlisted</span>
						{/if}
					</div>
					<div class="meta-row">
						<p class="creator">by @{data.handle}</p>
						<p class="counts">
							{data.visitCount} {data.visitCount === 1 ? 'visit' : 'visits'} ·
							{data.tokensResult.visibleCount}
							{data.tokensResult.visibleCount === 1 ? 'token' : 'tokens'}
							{#if data.isCreator}
								· {data.viewCount} {data.viewCount === 1 ? 'view' : 'views'}
							{/if}
						</p>
					</div>
				</header>

				<!-- Imagery -->
				{#if imageryUrl}
					<div class="imagery">
						<img src={imageryUrl} alt={value.imageAlt || value.title} class="image" />
					</div>
				{/if}

				<!-- Description -->
				{#if value.description}
					<p class="description">{value.description}</p>
				{/if}

				<!-- Tags -->
				{#if value.tags && value.tags.length > 0}
					<div class="tags">
						{#each value.tags as tag (tag)}
							<Tag label={tag} />
						{/each}
					</div>
				{/if}

				<!-- Charm Info -->
				{#if value.charmConfig?.enabled}
					<div class="charm-info">
						<span class="charm-symbol">{value.charmConfig.symbol || '✦'}</span>
						<div>
							<p class="charm-label">Charm available</p>
							{#if value.charmConfig.text}
								<p class="charm-text">{value.charmConfig.text}</p>
							{/if}
						</div>
					</div>
				{/if}

				<!-- Unified Single-Panel VisitFlow -->
				<div class="interaction-area">
					<VisitFlow
						cairnUri={data.cairn.uri}
						charmConfig={value.charmConfig}
						tokenConfig={value.tokenConfig}
						allowPrivateTokens={value.allowPrivateTokens === true}
						hasPrivateTokensSpace={Boolean(value.privateTokensSpaceUri)}
						isLoggedIn={Boolean(data.session)}
						hasVisited={data.hasVisited}
						initialVisitUri={data.initialVisitUri}
						currentCharm={data.currentCharm}
						currentPrivateCharm={data.currentPrivateCharm}
						spacesSupported={data.spacesSupported}
					/>
				</div>

				<!-- Visible Public Tokens -->
				<section class="tokens-section" aria-label="Tokens left here">
					<h2 class="section-heading">
						Tokens{data.tokensResult.visibleCount > 0
							? ` (${data.tokensResult.visibleCount})`
							: ''}
					</h2>

					{#if data.tokensResult.visible.length > 0}
						<div class="token-list">
							{#each data.tokensResult.visible as token (token.uri)}
								{@const parsed = parseTokenContent(token.authorDid, token.value.content)}
								<div class="token-card">
									<div class="token-header">
										<div class="token-author-row">
											{#if parsed.symbol}
												<span class="token-symbol">
													<span aria-hidden="true">{parsed.symbol.icon}</span>
													<span>{parsed.symbol.label}</span>
												</span>
											{/if}
											<span class="token-meta">
												@{token.authorHandle} ·
												{new Date(token.value.createdAt).toLocaleDateString()}
											</span>
										</div>

										{#if token.isOwnPending}
											<span class="pending-badge">Awaiting review</span>
										{/if}
									</div>

									{#if parsed.text}
										<p class="token-text">{parsed.text}</p>
									{/if}

									{#if parsed.imageUrl}
										<img
											src={parsed.imageUrl}
											alt={parsed.imageAlt}
											class="token-image"
										/>
									{/if}

									{#if parsed.link}
										<a
											href={parsed.link.href}
											target="_blank"
											rel="noopener noreferrer"
											class="token-link"
										>
											{parsed.link.label} ↗
										</a>
									{/if}
								</div>
							{/each}
						</div>
					{:else}
						<p class="empty-tokens">
							{data.moderationMode === 'review'
								? 'No tokens shown yet.'
								: 'No tokens left here yet.'}
						</p>
					{/if}
				</section>

				<!-- Raiser-Only Private Notes (visible only to creator and each note's own author) -->
				{#if data.privateTokens.length > 0}
					<section class="tokens-section" aria-label="Private notes for raiser">
						<h2 class="section-heading">
							Private Notes for Raiser ({data.privateTokens.length})
						</h2>
						<div class="token-list">
							{#each data.privateTokens as note (note.uri)}
								{@const parsed = parseTokenContent(note.authorDid, note.value.content)}
								<div class="token-card private-token-card">
									<div class="token-header">
										<div class="token-author-row">
											{#if parsed.symbol}
												<span class="token-symbol">
													<span aria-hidden="true">{parsed.symbol.icon}</span>
													<span>{parsed.symbol.label}</span>
												</span>
											{/if}
											<span class="token-meta">
												@{note.authorHandle} ·
												{new Date(note.value.createdAt).toLocaleDateString()}
											</span>
										</div>
										<span class="pending-badge">Private</span>
									</div>

									{#if parsed.text}
										<p class="token-text">{parsed.text}</p>
									{/if}

									{#if parsed.imageUrl}
										<img
											src={parsed.imageUrl}
											alt={parsed.imageAlt}
											class="token-image"
										/>
									{/if}

									{#if parsed.link}
										<a
											href={parsed.link.href}
											target="_blank"
											rel="noopener noreferrer"
											class="token-link"
										>
											{parsed.link.label} ↗
										</a>
									{/if}
								</div>
							{/each}
						</div>
					</section>
				{/if}

				<!-- Creator Inline Moderation Panel -->
				{#if data.isCreator}
					<ModerationPanel
						cairnUri={data.cairn.uri}
						moderationMode={data.moderationMode}
						pending={data.tokensResult.pending}
						shown={data.tokensResult.shown}
						hidden={data.tokensResult.hidden}
						spacesSupported={data.spacesSupported}
					/>
				{/if}

				<!-- Footer links: Share/QR, Settings, Report -->
				<div class="footer-links">
					<div class="footer-left">
						{#if showShareLink}
							<Button href={qrHref} variant="secondary" size="sm">Share / QR</Button>
						{/if}
						{#if data.isCreator}
							<Button href={settingsHref} variant="secondary" size="sm">Settings</Button>
						{/if}
					</div>
					{#if !data.isCreator}
						<Button
							type="button"
							variant="ghost"
							size="sm"
							onclick={() => (reportOpen = true)}
						>
							Report
						</Button>
					{/if}
				</div>
			</article>
		</main>
	</div>

	<ReportModal
		open={reportOpen}
		targetType="cairn"
		target={data.cairn.uri}
		targetLabel={value.title}
		onclose={() => (reportOpen = false)}
	/>
{/if}

<style>
	.status-card {
		margin-top: var(--space-8);
		padding: var(--space-6);
		background: var(--color-bg-subtle);
		border: 1px solid var(--color-bg-deep);
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
	}

	.status-card h1 {
		font-size: var(--text-2xl);
		margin: 0;
	}

	.status-desc {
		margin: 0;
		font-size: var(--text-sm);
		color: var(--color-text-muted);
		line-height: 1.6;
	}

	.status-actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-3);
		margin-top: var(--space-2);
	}

	.admin-banner {
		padding: var(--space-2) var(--space-3);
		border: 1px solid var(--color-error);
		color: var(--color-error);
		font-family: var(--font-mono);
		font-size: var(--text-xs);
	}

	.nav-actions {
		display: flex;
		align-items: center;
		gap: var(--space-1);
	}

	.cairn {
		display: flex;
		flex-direction: column;
		gap: var(--space-6);
		padding: var(--space-4) 0 var(--space-12);
	}

	.header {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
	}

	.title-row {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--space-3);
	}

	.title {
		font-size: var(--text-2xl);
		color: var(--cairn-text, var(--color-text));
		margin: 0;
	}

	.visibility-badge {
		padding: 0.125rem var(--space-2);
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		color: var(--cairn-accent, var(--color-text-muted));
		border: 1px solid color-mix(in srgb, var(--cairn-accent, var(--color-bg-deep)) 50%, transparent);
		letter-spacing: 0.03em;
	}

	.meta-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2) var(--space-4);
	}

	.creator,
	.counts {
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		color: var(--cairn-accent, var(--color-text-muted));
		margin: 0;
	}

	.counts {
		opacity: 0.85;
	}

	.imagery {
		margin: 0 calc(-1 * var(--space-4));
	}

	.image {
		width: 100%;
		height: auto;
		display: block;
	}

	.description {
		color: var(--cairn-text, var(--color-text));
		line-height: 1.7;
		margin: 0;
		opacity: 0.88;
		white-space: pre-wrap;
	}

	.tags {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}

	.charm-info {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		padding: var(--space-4);
		border: 1px solid color-mix(in srgb, var(--cairn-accent, var(--color-bg-deep)) 45%, transparent);
	}

	.charm-symbol {
		font-size: var(--text-2xl);
		line-height: 1;
	}

	.charm-label {
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		color: var(--cairn-accent, var(--color-text-muted));
		text-transform: uppercase;
		letter-spacing: 0.04em;
		margin: 0 0 var(--space-1);
	}

	.charm-text {
		margin: 0;
		color: var(--cairn-text, var(--color-text));
	}

	.interaction-area,
	.tokens-section {
		padding-top: var(--space-4);
		border-top: 1px solid color-mix(in srgb, var(--cairn-accent, var(--color-bg-deep)) 35%, transparent);
	}

	.tokens-section {
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
	}

	.section-heading {
		font-size: var(--text-lg);
		color: var(--cairn-text, var(--color-text));
		margin: 0;
	}

	.token-list {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
	}

	.token-card {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
		padding: var(--space-4);
		border: 1px solid color-mix(in srgb, var(--cairn-accent, var(--color-bg-deep)) 30%, transparent);
	}

	.private-token-card {
		border-style: dashed;
	}

	.token-header {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
	}

	.token-author-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
	}

	.token-symbol {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		color: var(--cairn-accent, var(--color-accent));
	}

	.token-meta {
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		color: var(--cairn-accent, var(--color-text-muted));
		opacity: 0.85;
	}

	.pending-badge {
		display: inline-flex;
		align-items: center;
		padding: 0.125rem var(--space-2);
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		color: var(--cairn-text, var(--color-text));
		border: 1px solid var(--cairn-accent, var(--color-accent));
		letter-spacing: 0.02em;
	}

	.token-text {
		margin: 0;
		color: var(--cairn-text, var(--color-text));
		font-size: var(--text-sm);
		line-height: 1.6;
		white-space: pre-wrap;
		word-break: break-word;
	}

	.token-image {
		max-width: 100%;
		max-height: 22rem;
		object-fit: contain;
		display: block;
		border: 1px solid color-mix(in srgb, var(--cairn-accent, var(--color-bg-deep)) 28%, transparent);
	}

	.token-link {
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		color: var(--cairn-accent, var(--color-accent));
		text-decoration: underline;
		text-underline-offset: 2px;
		word-break: break-all;
	}

	.empty-tokens {
		margin: 0;
		font-size: var(--text-sm);
		color: var(--cairn-accent, var(--color-text-muted));
		opacity: 0.8;
	}

	.footer-links {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		padding-top: var(--space-4);
		border-top: 1px solid color-mix(in srgb, var(--cairn-accent, var(--color-bg-deep)) 35%, transparent);
	}

	.footer-left {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
</style>
