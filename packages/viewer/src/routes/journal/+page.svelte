<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import type { PageData } from './$types';
	import type { CairnSummary } from '$lib/server/discovery';
	import { getBlobRefProxyUrl } from '$lib/blob';
	import NavBar from '$lib/components/ui/NavBar.svelte';
	import BottomNav from '$lib/components/ui/BottomNav.svelte';
	import Button from '$lib/components/ui/Button.svelte';
	import Tag from '$lib/components/ui/Tag.svelte';

	let { data }: { data: PageData } = $props();

	let confirmingCharmScope = $state<'public' | 'private' | null>(null);
	let clearingScope = $state<'public' | 'private' | null>(null);
	let clearError = $state<string | null>(null);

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

	function getSafeHttpsUrl(raw: unknown): { href: string; domain: string } | null {
		if (typeof raw !== 'string') return null;
		const trimmed = raw.trim();
		if (!trimmed) return null;
		try {
			const parsed = new URL(trimmed);
			if (parsed.protocol !== 'https:') return null;
			return {
				href: parsed.toString(),
				domain: parsed.hostname.replace(/^www\./, '')
			};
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
				link: null as { href: string; domain: string } | null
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
		const hasAny = Boolean(rawSymbol || rawText || imageUrl || link);

		return {
			symbol: rawSymbol ? formatSymbol(rawSymbol) : !hasAny ? formatSymbol('stone') : null,
			text: rawText,
			imageUrl,
			imageAlt,
			link
		};
	}

	function getCairnHref(summary: CairnSummary): string {
		return `/c/${encodeURIComponent(summary.handle)}/${encodeURIComponent(summary.name)}`;
	}

	function formatFallbackUri(uri: string): string {
		const parts = uri.split('/');
		return parts[parts.length - 1] || uri;
	}

	async function handleSetDownCharm(scope: 'public' | 'private') {
		clearingScope = scope;
		clearError = null;

		try {
			const res = await fetch('/api/cairns/charm/clear', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ scope })
			});

			const result = (await res.json().catch(() => ({}))) as { error?: string };
			if (!res.ok) {
				throw new Error(result.error || 'Failed to set down charm');
			}

			confirmingCharmScope = null;
			await invalidateAll();
		} catch (err) {
			clearError = err instanceof Error ? err.message : 'Something went wrong';
		} finally {
			clearingScope = null;
		}
	}

	const activeCharms = $derived([
		...(data.publicCharm ? [{ scope: 'public' as const, record: data.publicCharm }] : []),
		...(data.privateCharm ? [{ scope: 'private' as const, record: data.privateCharm }] : [])
	]);
</script>

<svelte:head>
	<title>Journal | Cairn</title>
	<meta name="description" content="Your visits, tokens, charms, and raised cairns." />
</svelte:head>

<div class="page">
	<NavBar showNav session={data.session}>
		{#snippet right()}
			<div class="nav-right">
				<span class="handle">@{data.userHandle || data.did.slice(0, 16)}</span>
				<form action="/api/auth/logout" method="POST">
					<Button variant="ghost" size="sm" type="submit">Sign out</Button>
				</form>
			</div>
		{/snippet}
	</NavBar>

	<main class="page-content">
		<div class="journal-wrap">
			<h1 class="page-title">Journal</h1>

			<!-- Current Charm(s) -->
			<section class="section" aria-label="Current charm">
				<h2 class="section-title">Current Charm</h2>

				{#if clearError}
					<p class="error-text" role="alert">{clearError}</p>
				{/if}

				{#if activeCharms.length > 0}
					<div class="charm-stack">
						{#each activeCharms as entry (entry.scope)}
							{@const summary = data.summaries[entry.record.value.cairn] ?? null}
							<div class="charm-card">
								<div class="charm-main">
									<span class="charm-symbol">
										{entry.record.value.content?.symbol || '✦'}
									</span>
									<div class="charm-body">
										<div class="list-row">
											<p class="charm-text">
												{entry.record.value.content?.text || 'A charm'}
											</p>
											{#if entry.scope === 'private'}
												<span class="subtle-badge">Private</span>
											{/if}
										</div>
										<div class="charm-meta">
											<span class="meta">
												Received
												{new Date(entry.record.value.receivedAt).toLocaleDateString()}
											</span>
											{#if summary}
												<span class="meta">
													· from <a href={getCairnHref(summary)}>{summary.title}</a>
												</span>
											{:else}
												<span class="meta">
													· {formatFallbackUri(entry.record.value.cairn)}
												</span>
											{/if}
										</div>
									</div>
								</div>

								{#if confirmingCharmScope === entry.scope}
									<div class="charm-confirm">
										<p class="meta">Archives this charm to your history.</p>
										<div class="charm-confirm-btns">
											<Button
												type="button"
												variant="secondary"
												size="sm"
												disabled={clearingScope === entry.scope}
												onclick={() => handleSetDownCharm(entry.scope)}
											>
												{clearingScope === entry.scope
													? 'Setting down...'
													: 'Confirm set down'}
											</Button>
											<Button
												type="button"
												variant="ghost"
												size="sm"
												disabled={clearingScope === entry.scope}
												onclick={() => {
													confirmingCharmScope = null;
													clearError = null;
												}}
											>
												Cancel
											</Button>
										</div>
									</div>
								{:else}
									<div class="charm-actions">
										<Button
											type="button"
											variant="ghost"
											size="sm"
											onclick={() => (confirmingCharmScope = entry.scope)}
										>
											Set down charm
										</Button>
									</div>
								{/if}
							</div>
						{/each}
					</div>
				{:else}
					<p class="empty">No charm yet. Visit a cairn to receive one.</p>
				{/if}
			</section>

			<!-- Cairns You've Raised -->
			<section class="section" aria-label="Cairns you have raised">
				<div class="section-header">
					<h2 class="section-title">Cairns You&apos;ve Raised</h2>
					<Button href="/raise" variant="secondary" size="sm">Raise a cairn</Button>
				</div>

				{#if data.raisedCairns.length > 0}
					<div class="list">
						{#each data.raisedCairns as record (record.uri)}
							{@const stats = data.raisedStats[record.uri] ?? {
								pendingCount: 0,
								viewCount: 0
							}}
							{@const visLabel =
								record.value.visibility === 'private'
									? 'Circle'
									: record.value.visibility === 'unlisted'
										? 'Unlisted'
										: 'Public'}
							<a
								href={`/c/${encodeURIComponent(data.userIdentifier)}/${encodeURIComponent(record.value.name)}`}
								class="list-item"
							>
								<div class="list-row">
									<p class="item-title">{record.value.title}</p>
									<div class="item-meta-row">
										<span class="subtle-badge">{visLabel}</span>
										{#if stats.pendingCount > 0}
											<span class="pending-badge">{stats.pendingCount} pending</span>
										{/if}
									</div>
								</div>
								<div class="item-meta-row">
									<span class="meta">/{record.value.name}</span>
									<span class="meta">
										{stats.viewCount} {stats.viewCount === 1 ? 'view' : 'views'}
									</span>
								</div>
								{#if record.value.tags && record.value.tags.length > 0}
									<div class="tags">
										{#each record.value.tags.slice(0, 3) as tag (tag)}
											<Tag label={tag} />
										{/each}
									</div>
								{/if}
							</a>
						{/each}
					</div>
				{:else}
					<p class="empty">You haven&apos;t raised any cairns yet.</p>
				{/if}
			</section>

			<!-- Places You've Visited -->
			<section class="section" aria-label="Places you have visited">
				<h2 class="section-title">Places You&apos;ve Visited</h2>

				{#if data.visits.length > 0}
					<div class="list">
						{#each data.visits as visit (visit.uri)}
							{@const summary = data.summaries[visit.cairnUri] ?? null}
							{@const dateLabel = new Date(visit.createdAt).toLocaleDateString()}

							{#if summary}
								<a href={getCairnHref(summary)} class="list-item">
									<div class="list-row">
										<p class="item-title">{summary.title}</p>
										<div class="item-meta-row">
											{#if visit.isPrivate}
												<span class="subtle-badge">Private</span>
											{/if}
											<span class="meta">{dateLabel}</span>
										</div>
									</div>
									<p class="meta">by @{summary.handle}</p>
									{#if visit.reflection}
										<p class="reflection-preview">&ldquo;{visit.reflection}&rdquo;</p>
									{/if}
								</a>
							{:else}
								<div class="list-item">
									<div class="list-row">
										<p class="visit-uri">{formatFallbackUri(visit.cairnUri)}</p>
										<div class="item-meta-row">
											{#if visit.isPrivate}
												<span class="subtle-badge">Private</span>
											{/if}
											<span class="meta">{dateLabel}</span>
										</div>
									</div>
									{#if visit.reflection}
										<p class="reflection-preview">&ldquo;{visit.reflection}&rdquo;</p>
									{/if}
								</div>
							{/if}
						{/each}
					</div>
				{:else}
					<p class="empty">No visits yet.</p>
				{/if}
			</section>

			<!-- Tokens You've Left -->
			<section class="section" aria-label="Tokens you have left">
				<h2 class="section-title">Tokens You&apos;ve Left</h2>

				{#if data.tokens.length > 0}
					<div class="list">
						{#each data.tokens as record (record.uri)}
							{@const summary = data.summaries[record.value.cairn] ?? null}
							{@const parsed = parseTokenContent(data.did, record.value.content)}
							{@const dateLabel = new Date(record.value.createdAt).toLocaleDateString()}

							<div class="list-item">
								<div class="list-row">
									{#if summary}
										<a href={getCairnHref(summary)} class="item-link">
											{summary.title}
										</a>
									{:else}
										<span class="visit-uri">
											{formatFallbackUri(record.value.cairn)}
										</span>
									{/if}
									<span class="meta">{dateLabel}</span>
								</div>

								<div class="token-content-row">
									{#if parsed.imageUrl}
										<img
											src={parsed.imageUrl}
											alt={parsed.imageAlt}
											class="token-thumb"
										/>
									{/if}
									<div class="token-col">
										{#if parsed.symbol}
											<span class="token-symbol-pill">
												<span aria-hidden="true">{parsed.symbol.icon}</span>
												<span>{parsed.symbol.label}</span>
											</span>
										{/if}
										{#if parsed.text}
											<p class="token-snippet">{parsed.text}</p>
										{/if}
										{#if parsed.link}
											<a
												href={parsed.link.href}
												target="_blank"
												rel="noopener noreferrer"
												class="token-link-chip"
											>
												{parsed.link.domain} ↗
											</a>
										{/if}
									</div>
								</div>
							</div>
						{/each}
					</div>
				{:else}
					<p class="empty">No tokens left yet.</p>
				{/if}
			</section>

			<!-- Charm History -->
			<section class="section" aria-label="Charm history">
				<h2 class="section-title">Charm History</h2>

				{#if data.history.length > 0}
					<div class="list">
						{#each data.history as item (item.uri)}
							{@const summary = data.summaries[item.cairnUri] ?? null}
							<div class="history-item">
								<span>{item.symbol || '✦'}</span>
								<div class="history-body">
									<div class="item-meta-row">
										<span>{item.text || 'A charm'}</span>
										{#if item.isPrivate}
											<span class="subtle-badge">Private</span>
										{/if}
									</div>
									{#if summary}
										<span class="meta">
											from <a href={getCairnHref(summary)}>{summary.title}</a>
										</span>
									{:else}
										<span class="meta">{formatFallbackUri(item.cairnUri)}</span>
									{/if}
								</div>
								<span class="meta history-date">
									{new Date(item.receivedAt).toLocaleDateString()}
								</span>
							</div>
						{/each}
					</div>
				{:else}
					<p class="empty">Your charm history will appear here.</p>
				{/if}
			</section>

			<!-- Spaces Status & Portable JSON Export -->
			<section class="ownership-card" aria-label="ATProto data ownership and export">
				<div class="ownership-header">
					<h2 class="ownership-title">Your Records &amp; Privacy</h2>
					<span class="subtle-badge">
						{data.spacesSupported ? 'Spaces active' : 'Public PDS'}
					</span>
				</div>
				<p class="ownership-desc">
					{#if data.spacesSupported}
						Your PDS supports ATProto Spaces — private journal visits, private charms,
						private moderation hide lists, and invite-only Circle cairns are enabled.
					{:else}
						Your PDS does not advertise ATProto Spaces yet. Public cairns, visits,
						tokens, and charms work normally; private journal Spaces will activate
						automatically when supported.
					{/if}
				</p>
				<div>
					<a href="/api/cairns/export" download class="export-link">
						Export my records (JSON)
					</a>
				</div>
			</section>
		</div>
	</main>

	<BottomNav />
</div>

<style>
	.nav-right {
		display: flex;
		align-items: center;
		gap: var(--space-3);
	}

	.handle {
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		color: var(--color-text-muted);
		max-width: 10rem;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.journal-wrap {
		padding: var(--space-4) 0 var(--space-12);
	}

	.page-title {
		font-size: var(--text-2xl);
		margin-bottom: var(--space-8);
	}

	.section {
		margin-bottom: var(--space-8);
	}

	.section-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		margin-bottom: var(--space-4);
	}

	.section-title {
		font-size: var(--text-lg);
		margin-bottom: var(--space-4);
		color: var(--color-text);
	}

	.section-header .section-title {
		margin-bottom: 0;
	}

	.charm-stack {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
	}

	.charm-card {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		padding: var(--space-4);
		border: 1px solid var(--color-bg-deep);
		background-color: var(--color-bg-subtle);
	}

	.charm-main {
		display: flex;
		align-items: flex-start;
		gap: var(--space-4);
	}

	.charm-symbol {
		font-size: var(--text-2xl);
		line-height: 1.2;
	}

	.charm-body {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: var(--space-1);
	}

	.charm-text {
		margin: 0;
		color: var(--color-text);
	}

	.charm-meta {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
	}

	.charm-actions {
		display: flex;
		justify-content: flex-end;
		padding-top: var(--space-2);
		border-top: 1px solid var(--color-bg-deep);
	}

	.charm-confirm {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
		padding-top: var(--space-3);
		border-top: 1px solid var(--color-bg-deep);
	}

	.charm-confirm-btns {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}

	.error-text {
		margin: 0 0 var(--space-3);
		font-size: var(--text-xs);
		color: var(--color-error);
	}

	.list {
		display: flex;
		flex-direction: column;
	}

	.list-item {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
		padding: var(--space-3);
		border-bottom: 1px solid var(--color-bg-deep);
		text-decoration: none;
		color: var(--color-text);
		transition: background-color var(--transition-fast);
	}

	.list-item:hover {
		background-color: var(--color-bg-subtle);
	}

	.list-row {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--space-3);
		flex-wrap: wrap;
	}

	.item-title {
		margin: 0;
		color: var(--color-text);
	}

	.item-link {
		color: var(--color-text);
		text-decoration: none;
	}

	.item-link:hover {
		color: var(--color-accent);
	}

	.item-meta-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
	}

	.pending-badge {
		display: inline-flex;
		align-items: center;
		padding: 0.125rem var(--space-2);
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		color: var(--color-bg);
		background-color: var(--color-accent);
		letter-spacing: 0.02em;
	}

	.subtle-badge {
		display: inline-flex;
		align-items: center;
		padding: 0.125rem var(--space-2);
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		color: var(--color-text-muted);
		border: 1px solid var(--color-bg-deep);
		letter-spacing: 0.02em;
	}

	.tags {
		display: flex;
		gap: var(--space-2);
		flex-wrap: wrap;
	}

	.visit-uri {
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		color: var(--color-text-muted);
		word-break: break-all;
		margin: 0;
	}

	.reflection-preview {
		margin: 0;
		font-size: var(--text-sm);
		color: var(--color-text-muted);
		font-style: italic;
	}

	.token-content-row {
		display: flex;
		align-items: flex-start;
		gap: var(--space-3);
	}

	.token-col {
		display: flex;
		flex-direction: column;
		gap: var(--space-1);
		min-width: 0;
	}

	.token-symbol-pill {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		color: var(--color-accent);
	}

	.token-snippet {
		margin: 0;
		font-size: var(--text-sm);
		color: var(--color-text);
		line-height: 1.5;
	}

	.token-thumb {
		width: 4.5rem;
		height: 4.5rem;
		object-fit: cover;
		border: 1px solid var(--color-bg-deep);
		display: block;
		flex-shrink: 0;
	}

	.token-link-chip {
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		color: var(--color-accent);
		text-decoration: underline;
		text-underline-offset: 2px;
		word-break: break-all;
	}

	.history-item {
		display: flex;
		align-items: flex-start;
		gap: var(--space-3);
		padding: var(--space-3);
		border-bottom: 1px solid var(--color-bg-deep);
		font-size: var(--text-sm);
	}

	.history-body {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: var(--space-1);
	}

	.history-date {
		margin-left: auto;
		white-space: nowrap;
	}

	.empty {
		color: var(--color-text-subtle);
		font-size: var(--text-sm);
	}

	.ownership-card {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		padding: var(--space-4);
		background: var(--color-bg-subtle);
		border: 1px solid var(--color-bg-deep);
	}

	.ownership-header {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
	}

	.ownership-title {
		font-size: var(--text-base);
		margin: 0;
		color: var(--color-text);
	}

	.ownership-desc {
		margin: 0;
		font-size: var(--text-sm);
		color: var(--color-text-muted);
		line-height: 1.6;
	}

	.export-link {
		display: inline-flex;
		align-items: center;
		padding: var(--space-2) var(--space-4);
		border: 1px solid var(--color-accent);
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		color: var(--color-text);
		letter-spacing: 0.03em;
		text-decoration: none;
		transition: background-color var(--transition-fast);
	}

	.export-link:hover {
		background: color-mix(in srgb, var(--color-accent) 16%, transparent);
		color: var(--color-text);
	}
</style>
