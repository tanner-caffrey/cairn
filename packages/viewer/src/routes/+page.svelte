<script lang="ts">
	import type { PageData } from './$types';
	import NavBar from '$lib/components/ui/NavBar.svelte';
	import BottomNav from '$lib/components/ui/BottomNav.svelte';
	import Button from '$lib/components/ui/Button.svelte';
	import TrailMap from '$lib/components/trail/TrailMap.svelte';

	let { data }: { data: PageData } = $props();

	let signingOut = $state(false);

	const DEMO_MARKERS = [
		{ x: 800, y: 600 },
		{ x: 1200, y: 900 },
		{ x: 1600, y: 700 },
		{ x: 1000, y: 1400 },
		{ x: 1800, y: 1200 },
		{ x: 600, y: 1100 },
		{ x: 2000, y: 500 },
		{ x: 1400, y: 1600 },
		{ x: 2200, y: 1000 },
		{ x: 500, y: 1800 }
	];

	const DEMO_PATH = `M ${DEMO_MARKERS.map((m) => `${m.x} ${m.y}`).join(' L ')}`;

	async function handleSignOut() {
		signingOut = true;
		try {
			await fetch('/api/auth/logout', { method: 'POST' });
		} finally {
			window.location.href = '/';
		}
	}
</script>

<svelte:head>
	<title>{data.authenticated ? 'Trail — Cairn' : 'Cairn — Digital Shrines & Landmarks'}</title>
</svelte:head>

{#if data.authenticated}
	<div class="page">
		<NavBar showNav session={data.session}>
			{#snippet right()}
				<Button variant="ghost" size="sm" disabled={signingOut} onclick={handleSignOut}>
					{signingOut ? 'Signing out…' : 'Sign out'}
				</Button>
			{/snippet}
		</NavBar>

		<TrailMap
			ownMarkers={data.ownMarkers}
			visitedMarkers={data.visitedMarkers}
			discoverableMarkers={data.discoverableMarkers}
			currentCharm={data.currentCharm}
			defaultSeed={data.defaultSeed}
		/>

		<BottomNav />
	</div>
{:else}
	<div class="page landingPage">
		<!-- Blurred, non-interactive topographic trail backdrop -->
		<div class="backdrop" aria-hidden="true">
			<div class="backdropCanvas">
				<svg class="backdropSvg" viewBox="0 0 3000 3000">
					<path
						d={DEMO_PATH}
						fill="none"
						stroke="var(--color-accent)"
						stroke-width="2"
						stroke-dasharray="8 6"
						opacity="0.4"
					/>
				</svg>
				{#each DEMO_MARKERS as m, i (i)}
					<div class="backdropDot" style:left="{m.x}px" style:top="{m.y}px"></div>
				{/each}
			</div>
		</div>

		<NavBar session={data.session}>
			{#snippet right()}
				<Button variant="secondary" size="sm" href="/login">Sign in</Button>
			{/snippet}
		</NavBar>

		<main class="page-content landingContent">
			<!-- Hero -->
			<div class="hero">
				<h1 class="title">Cairn</h1>
				<p class="definition">
					<span class="defWord">cairn</span>
					<span class="defPronunciation">/kɛrn/</span>
					<span class="defPartOfSpeech">n.</span>
					a heap of stones set up as a memorial or landmark.
				</p>
				<p class="description">
					Explore trails. Discover cairns that others have raised. Leave a token from your
					journey. Carry a charm from where you&apos;ve been.
				</p>

				<div class="actions">
					<Button href="/login">Start walking</Button>
					<Button variant="secondary" href="/about">Learn more</Button>
				</div>
			</div>

			<!-- Trail narrative -->
			<div class="trail">
				<div class="trailLine" aria-hidden="true"></div>

				<div class="moment">
					<div class="momentDot" aria-hidden="true"></div>
					<div class="momentContent">
						<h3>Explore</h3>
						<p>
							Walk the trails. Your map is yours alone &mdash; shaped by a seed only
							you hold.
						</p>
					</div>
				</div>

				<div class="moment">
					<div class="momentDot" aria-hidden="true"></div>
					<div class="momentContent">
						<h3>Discover</h3>
						<p>
							Come across cairns others have raised &mdash; or raise your own. A QR
							code on a trailhead, an NFC tag on a bench, a quiet page built for
							someone you love.
						</p>
					</div>
				</div>

				<div class="moment">
					<div class="momentDot" aria-hidden="true"></div>
					<div class="momentContent">
						<h3>Leave a token</h3>
						<p>
							What you&apos;ve gathered along the way, you can leave behind. A stone,
							a note, an image. It lives in your record &mdash; nobody can erase it.
						</p>
					</div>
				</div>

				<div class="moment">
					<div class="momentDot" aria-hidden="true"></div>
					<div class="momentContent">
						<h3>Carry a charm</h3>
						<p>
							One at a time, like something you picked up from a place you&apos;ve
							been. A keepsake, a relic, a quiet mark of passage.
						</p>
					</div>
				</div>
			</div>
		</main>

		<footer class="footer">
			<a href="/about">About</a>
		</footer>
	</div>
{/if}

<style>
	.landingPage {
		position: relative;
	}

	.landingContent {
		position: relative;
		z-index: 1;
	}

	/* Blurred backdrop */
	.backdrop {
		position: fixed;
		inset: 0;
		overflow: hidden;
		pointer-events: none;
		z-index: 0;
		filter: blur(6px);
		opacity: 0.3;
	}

	.backdropCanvas {
		position: absolute;
		width: 3000px;
		height: 3000px;
		top: 50%;
		left: 50%;
		transform: translate(-50%, -50%);
		background-color: var(--color-bg);
		background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='300' height='300' viewBox='0 0 300 300'%3E%3Cg fill='none' stroke='%233A3E36' stroke-width='0.6' opacity='0.45'%3E%3Cellipse cx='150' cy='150' rx='130' ry='90'/%3E%3Cellipse cx='150' cy='150' rx='105' ry='68'/%3E%3Cellipse cx='150' cy='150' rx='80' ry='48'/%3E%3Cellipse cx='150' cy='150' rx='50' ry='28'/%3E%3Cellipse cx='150' cy='150' rx='20' ry='10'/%3E%3Cellipse cx='50' cy='260' rx='90' ry='60' transform='rotate(-20 50 260)'/%3E%3Cellipse cx='50' cy='260' rx='60' ry='38' transform='rotate(-20 50 260)'/%3E%3Cellipse cx='50' cy='260' rx='28' ry='15' transform='rotate(-20 50 260)'/%3E%3Cellipse cx='270' cy='50' rx='75' ry='50' transform='rotate(30 270 50)'/%3E%3Cellipse cx='270' cy='50' rx='45' ry='28' transform='rotate(30 270 50)'/%3E%3Cellipse cx='270' cy='50' rx='15' ry='8' transform='rotate(30 270 50)'/%3E%3C/g%3E%3C/svg%3E");
		background-size: 300px 300px;
	}

	.backdropSvg {
		position: absolute;
		top: 0;
		left: 0;
		width: 100%;
		height: 100%;
	}

	.backdropDot {
		position: absolute;
		width: 1rem;
		height: 1rem;
		border-radius: 50%;
		background: var(--color-bg-subtle);
		border: 2px solid var(--color-accent);
		transform: translate(-50%, -50%);
		opacity: 0.6;
	}

	/* Hero */
	.hero {
		margin-top: var(--space-12);
		margin-bottom: var(--space-16);
	}

	.title {
		font-size: clamp(2.5rem, 6vw, 4rem);
		color: var(--color-text);
		margin-bottom: var(--space-6);
	}

	.definition {
		font-size: var(--text-base);
		color: var(--color-text-muted);
		margin: 0 0 var(--space-6);
		max-width: 32rem;
		line-height: 1.7;
	}

	.defWord {
		font-family: var(--font-heading);
		font-style: italic;
		color: var(--color-text);
	}

	.defPronunciation {
		font-family: var(--font-mono);
		font-size: var(--text-sm);
		color: var(--color-text-subtle);
	}

	.defPartOfSpeech {
		font-family: var(--font-mono);
		font-size: var(--text-sm);
		font-style: italic;
		color: var(--color-text-subtle);
	}

	.description {
		color: var(--color-text-muted);
		font-size: var(--text-sm);
		max-width: 32rem;
		line-height: 1.8;
		margin: 0 0 var(--space-8);
	}

	.actions {
		display: flex;
		gap: var(--space-4);
		flex-wrap: wrap;
	}

	/* Trail narrative */
	.trail {
		position: relative;
		padding-left: var(--space-8);
		margin-bottom: var(--space-12);
	}

	.trailLine {
		position: absolute;
		left: 0.4375rem;
		top: 0;
		bottom: 0;
		width: 0;
		border-left: 1px dashed var(--color-accent);
		opacity: 0.4;
	}

	.moment {
		position: relative;
		margin-bottom: var(--space-8);
	}

	.moment:last-child {
		margin-bottom: 0;
	}

	.momentDot {
		position: absolute;
		left: calc(-1 * var(--space-8));
		top: 0.35rem;
		width: 0.875rem;
		height: 0.875rem;
		border-radius: 50%;
		border: 1px solid var(--color-accent);
		background-color: var(--color-bg);
	}

	.momentContent h3 {
		font-family: var(--font-heading);
		font-size: var(--text-lg);
		margin: 0 0 var(--space-2);
	}

	.momentContent p {
		color: var(--color-text-muted);
		font-size: var(--text-sm);
		margin: 0;
		line-height: 1.8;
		max-width: 28rem;
	}

	/* Footer */
	.footer {
		position: relative;
		z-index: 1;
		text-align: center;
		padding: var(--space-8) var(--space-4);
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		color: var(--color-text-subtle);
	}

	.footer a {
		color: var(--color-text-subtle);
	}

	.footer a:hover {
		color: var(--color-accent);
	}
</style>
