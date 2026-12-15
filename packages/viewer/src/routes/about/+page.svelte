<script lang="ts">
	import type { PageData } from './$types';
	import NavBar from '$lib/components/ui/NavBar.svelte';
	import BottomNav from '$lib/components/ui/BottomNav.svelte';
	import Button from '$lib/components/ui/Button.svelte';

	let { data }: { data: PageData } = $props();

	const TOKEN_SYMBOLS = [
		{ name: 'Stone', glyph: '🪨', note: 'A marker of arrival and presence' },
		{ name: 'Flower', glyph: '🌸', note: 'Gratitude, remembrance, or beauty' },
		{ name: 'Candle', glyph: '🕯️', note: 'A quiet light held in reflection' },
		{ name: 'Leaf', glyph: '🌿', note: 'Renewal, seasons, and passing time' }
	] as const;
</script>

<svelte:head>
	<title>About — Cairn</title>
</svelte:head>

<div class="page">
	<NavBar showNav session={data.session}>
		{#snippet right()}
			{#if !data.session}
				<Button variant="secondary" size="sm" href="/login">Sign in</Button>
			{/if}
		{/snippet}
	</NavBar>

	<main class="page-content">
		<div class="stack">
			<header class="header">
				<span class="meta">ABOUT CAIRN</span>
				<h1>Waypoints for memory and meaning</h1>
				<p class="muted">
					Cairn is a quiet space for digital shrines, memorials, and landmarks on the
					decentralized ATProto network. Like stone stacks left along a mountain pass,
					each cairn marks a place worth pausing for.
				</p>
			</header>

			<section class="card">
				<h2>The Trail</h2>
				<p class="muted">
					Your Trail is an illustrated topographic landscape of the cairns you have
					raised, the ones you have visited, and public landmarks shared across the
					network. Pan across the terrain to wander, or share a map seed with a friend so
					you can walk the same contours together.
				</p>
			</section>

			<section class="card">
				<h2>Raise a Cairn</h2>
				<p class="muted">
					Raise a cairn for a person, a moment, a place, or a quiet intention. Start from
					a template or build your own with imagery, a custom theme, tags, and moderation
					controls &mdash; and optionally print a QR code or write an NFC tag so physical
					places open directly to your digital shrine.
				</p>
			</section>

			<section class="card">
				<h2>Visits &amp; Tokens</h2>
				<p class="muted">
					Anyone with an ATProto account can sign in to mark a visit and leave a token.
					Depending on how a cairn is configured, visitors can choose a symbol and pair
					it with words, an image, or a link.
				</p>
				<div class="symbolGrid">
					{#each TOKEN_SYMBOLS as token (token.name)}
						<div class="symbolItem">
							<span class="symbolGlyph" aria-hidden="true">{token.glyph}</span>
							<div class="symbolText">
								<span class="symbolName">{token.name}</span>
								<span class="symbolNote">{token.note}</span>
							</div>
						</div>
					{/each}
				</div>
			</section>

			<section class="card">
				<h2>Charms</h2>
				<p class="muted">
					Some cairns offer a charm to visitors &mdash; a quiet keepsake you carry one at
					a time along your journey. Accepting a new charm archives your previous one in
					your Journal history, and you can set down a charm whenever you choose.
				</p>
			</section>

			<section class="card">
				<h2>Privacy &amp; ATProto Spaces</h2>
				<p class="muted">
					When your Personal Data Server supports ATProto Spaces, Cairn unlocks optional
					private layers that stay in your own account: a private Journal Space for
					personal visits, reflections, and charms; private creator moderation lists;
					raiser-only private notes; and invite-only Circle cairns shared with chosen
					people.
				</p>
			</section>

			<section class="card">
				<h2>Your Data, Your Repository</h2>
				<p class="muted">
					Every cairn, visit, token, and charm is stored directly in your own ATProto
					repository &mdash; never locked inside a proprietary database. You can inspect
					or export a complete portable JSON archive of your Cairn records from your
					Journal at any time.
				</p>
			</section>

			<div class="cta">
				{#if data.session}
					<Button href="/">Return to the Trail</Button>
					<Button variant="secondary" href="/journal">Open Journal</Button>
				{:else}
					<Button href="/login">Start walking</Button>
					<Button variant="secondary" href="/">Back to home</Button>
				{/if}
			</div>
		</div>
	</main>

	{#if data.session}
		<BottomNav />
	{/if}
</div>

<style>
	.stack {
		display: flex;
		flex-direction: column;
		gap: var(--space-6);
		padding-top: var(--space-6);
		padding-bottom: var(--space-12);
	}

	.header {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
	}

	.card {
		padding: var(--space-6);
		background: var(--color-bg-subtle);
		border: 1px solid var(--color-bg-deep);
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
	}

	.card h2 {
		font-size: var(--text-xl);
	}

	.muted {
		margin: 0;
		color: var(--color-text-muted);
	}

	.symbolGrid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr));
		gap: var(--space-3);
		margin-top: var(--space-2);
	}

	.symbolItem {
		display: flex;
		align-items: flex-start;
		gap: var(--space-3);
		padding: var(--space-3);
		background: var(--color-bg);
		border: 1px solid var(--color-bg-deep);
	}

	.symbolGlyph {
		font-size: var(--text-xl);
		line-height: 1.2;
	}

	.symbolText {
		display: flex;
		flex-direction: column;
		gap: var(--space-1);
	}

	.symbolName {
		font-family: var(--font-mono);
		font-size: var(--text-sm);
		color: var(--color-text);
	}

	.symbolNote {
		font-size: var(--text-xs);
		color: var(--color-text-muted);
	}

	.cta {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-3);
		padding-top: var(--space-2);
	}
</style>
