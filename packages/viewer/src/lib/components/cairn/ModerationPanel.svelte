<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { getBlobRefProxyUrl } from '$lib/blob';
	import type { ResolvedToken } from '$lib/server/discovery';
	import Button from '$lib/components/ui/Button.svelte';

	type TabKey = 'pending' | 'shown' | 'hidden';

	interface Props {
		cairnUri: string;
		moderationMode: 'review' | 'open';
		pending: ResolvedToken[];
		shown: ResolvedToken[];
		hidden: ResolvedToken[];
		spacesSupported?: boolean;
	}

	let {
		cairnUri,
		moderationMode,
		pending,
		shown,
		hidden,
		spacesSupported = false
	}: Props = $props();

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

	function parseContent(authorDid: string, content: Record<string, unknown> | undefined) {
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

	let selectedTab = $state<TabKey | null>(null);
	const activeTab = $derived<TabKey>(
		selectedTab ?? (pending.length > 0 || moderationMode === 'review' ? 'pending' : 'shown')
	);
	let overrides = $state<Record<string, 'shown' | 'hidden'>>({});
	let spaceStoredNotice = $state<string | null>(null);
	let busyUri = $state<string | null>(null);
	let error = $state<string | null>(null);

	const buckets = $derived.by(() => {
		const seen: Record<string, ResolvedToken> = {};
		for (const token of [...pending, ...shown, ...hidden]) {
			if (!(token.uri in seen)) {
				const ov = overrides[token.uri];
				seen[token.uri] = ov ? { ...token, status: ov } : token;
			}
		}
		const all = Object.values(seen);
		return {
			pending: all.filter((t) => t.status === 'pending'),
			shown: all.filter((t) => t.status === 'shown'),
			hidden: all.filter((t) => t.status === 'hidden')
		};
	});

	const currentList = $derived(buckets[activeTab]);

	async function handleModerate(tokenUri: string, status: 'shown' | 'hidden') {
		busyUri = tokenUri;
		error = null;
		spaceStoredNotice = null;

		try {
			const res = await fetch('/api/cairns/moderate', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ cairnUri, tokenUri, status })
			});

			const data = (await res.json().catch(() => ({}))) as {
				error?: string;
				storedInSpace?: boolean;
			};

			if (!res.ok) {
				throw new Error(data.error || 'Failed to update token status');
			}

			overrides = { ...overrides, [tokenUri]: status };
			if (data.storedInSpace) {
				spaceStoredNotice = 'Stored privately in your Space';
			}
			await invalidateAll();
		} catch (err) {
			error = err instanceof Error ? err.message : 'Moderation update failed';
		} finally {
			busyUri = null;
		}
	}
</script>

<section class="panel" aria-label="Token moderation">
	<div class="header">
		<h2 class="title">Moderation</h2>
		<span class="mode-badge">
			Mode: {moderationMode === 'review' ? 'Review before showing' : 'Open'}
			{#if spacesSupported}
				· Private hide list active
			{/if}
		</span>
	</div>

	<div class="tabs" role="tablist" aria-label="Token moderation status">
		{#each ['pending', 'shown', 'hidden'] as const as tab (tab)}
			<button
				type="button"
				role="tab"
				aria-selected={activeTab === tab}
				class="tab"
				class:tab-active={activeTab === tab}
				onclick={() => (selectedTab = tab)}
			>
				{#if tab === 'pending'}
					Pending ({buckets.pending.length})
				{:else if tab === 'shown'}
					Shown ({buckets.shown.length})
				{:else}
					Hidden ({buckets.hidden.length})
				{/if}
			</button>
		{/each}
	</div>

	{#if spaceStoredNotice}
		<div class="space-notice" role="status">{spaceStoredNotice}</div>
	{/if}

	{#if error}
		<div class="error" role="alert">{error}</div>
	{/if}

	{#if currentList.length === 0}
		<p class="empty">
			{#if activeTab === 'pending'}
				No tokens awaiting review.
			{:else if activeTab === 'shown'}
				No tokens currently shown.
			{:else}
				No hidden tokens.
			{/if}
		</p>
	{:else}
		<div class="list">
			{#each currentList as token (token.uri)}
				{@const parsed = parseContent(token.authorDid, token.value.content)}
				{@const isBusy = busyUri === token.uri}
				<div class="item">
					<div class="item-meta">
						<span>@{token.authorHandle}</span>
						<span>{new Date(token.value.createdAt).toLocaleDateString()}</span>
					</div>

					<div class="content">
						{#if parsed.symbol}
							<span class="symbol">
								<span aria-hidden="true">{parsed.symbol.icon}</span>
								<span>{parsed.symbol.label}</span>
							</span>
						{/if}
						{#if parsed.text}
							<p class="text">{parsed.text}</p>
						{/if}
						{#if parsed.imageUrl}
							<img src={parsed.imageUrl} alt={parsed.imageAlt} class="image" />
						{/if}
						{#if parsed.link}
							<a
								href={parsed.link.href}
								target="_blank"
								rel="noopener noreferrer"
								class="link"
							>
								{parsed.link.href} ↗
							</a>
						{/if}
					</div>

					<div class="actions">
						{#if token.status !== 'shown'}
							<Button
								type="button"
								variant="secondary"
								size="sm"
								disabled={isBusy}
								onclick={() => handleModerate(token.uri, 'shown')}
							>
								{isBusy ? 'Saving...' : 'Approve'}
							</Button>
						{/if}
						{#if token.status !== 'hidden'}
							<Button
								type="button"
								variant="ghost"
								size="sm"
								disabled={isBusy}
								onclick={() => handleModerate(token.uri, 'hidden')}
							>
								{isBusy ? 'Saving...' : 'Hide'}
							</Button>
						{/if}
					</div>
				</div>
			{/each}
		</div>
	{/if}
</section>

<style>
	.panel {
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
		padding: var(--space-4);
		border: 1px solid var(--cairn-accent, var(--color-bg-deep));
		border-color: color-mix(in srgb, var(--cairn-accent, var(--color-bg-deep)) 45%, transparent);
	}

	.header {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--space-2);
	}

	.title {
		font-size: var(--text-lg);
		color: var(--cairn-text, var(--color-text));
		margin: 0;
	}

	.mode-badge {
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		color: var(--cairn-accent, var(--color-text-muted));
		letter-spacing: 0.03em;
	}

	.tabs {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		border-bottom: 1px solid color-mix(in srgb, var(--cairn-accent, var(--color-bg-deep)) 30%, transparent);
		padding-bottom: var(--space-2);
	}

	.tab {
		background: transparent;
		border: 1px solid transparent;
		padding: var(--space-1) var(--space-3);
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		color: var(--cairn-text, var(--color-text-muted));
		opacity: 0.7;
		cursor: pointer;
		letter-spacing: 0.02em;
		transition: all var(--transition-fast);
	}

	.tab:hover {
		opacity: 1;
	}

	.tab-active {
		opacity: 1;
		color: var(--cairn-text, var(--color-text));
		border-color: var(--cairn-accent, var(--color-accent));
	}

	.space-notice {
		padding: var(--space-2) var(--space-3);
		border: 1px solid color-mix(in srgb, var(--cairn-accent, var(--color-accent)) 55%, transparent);
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		color: var(--cairn-text, var(--color-text));
	}

	.error {
		padding: var(--space-2) var(--space-3);
		border: 1px solid var(--color-error);
		color: var(--color-error);
		font-size: var(--text-sm);
	}

	.list {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
	}

	.item {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
		padding: var(--space-3);
		border: 1px solid color-mix(in srgb, var(--cairn-accent, var(--color-bg-deep)) 28%, transparent);
	}

	.item-meta {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		color: var(--cairn-accent, var(--color-text-muted));
	}

	.content {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
	}

	.symbol {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		color: var(--cairn-accent, var(--color-accent));
	}

	.text {
		margin: 0;
		color: var(--cairn-text, var(--color-text));
		font-size: var(--text-sm);
		line-height: 1.6;
		white-space: pre-wrap;
		word-break: break-word;
	}

	.image {
		max-width: 100%;
		max-height: 14rem;
		object-fit: contain;
		display: block;
		border: 1px solid color-mix(in srgb, var(--cairn-accent, var(--color-bg-deep)) 25%, transparent);
	}

	.link {
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		color: var(--cairn-accent, var(--color-accent));
		text-decoration: underline;
		text-underline-offset: 2px;
		word-break: break-all;
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		padding-top: var(--space-1);
	}

	.empty {
		margin: 0;
		font-size: var(--text-sm);
		color: var(--cairn-accent, var(--color-text-muted));
		opacity: 0.8;
	}
</style>
