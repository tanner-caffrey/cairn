<script lang="ts">
	import type { Snippet } from 'svelte';
	import { page } from '$app/state';

	interface NavSession {
		did: string;
		handle: string;
		isMock?: boolean;
		isAdmin?: boolean;
	}

	interface Props {
		showNav?: boolean;
		adaptive?: boolean;
		session?: NavSession | null;
		right?: Snippet;
	}

	let { showNav = false, adaptive = false, session = null, right }: Props = $props();

	let pathname = $derived(page.url.pathname);

	let navLinks = $derived([
		{ href: '/', label: 'Trail' },
		{ href: '/raise', label: 'Raise' },
		{ href: '/journal', label: 'Journal' },
		{ href: '/about', label: 'About' },
		...(session?.isAdmin ? [{ href: '/admin/blocklist', label: 'Admin' }] : [])
	]);

	function isLinkActive(href: string, currentPath: string): boolean {
		return href === '/' ? currentPath === '/' : currentPath.startsWith(href);
	}
</script>

<nav class="nav" class:adaptive aria-label="Primary navigation">
	<div class="left">
		<a href="/" class="wordmark">Cairn</a>
		{#if showNav}
			<div class="navLinks">
				{#each navLinks as link (link.href)}
					<a
						href={link.href}
						class="navLink"
						class:navLinkActive={isLinkActive(link.href, pathname)}
					>
						{link.label}
					</a>
				{/each}
			</div>
		{/if}
	</div>
	{#if right}
		<div class="right">
			{@render right()}
		</div>
	{/if}
</nav>

<style>
	.nav {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: var(--space-3) var(--space-4);
		border-bottom: 1px solid var(--color-bg-deep);
	}

	.left {
		display: flex;
		align-items: center;
		gap: var(--space-6);
	}

	.wordmark {
		font-family: var(--font-heading);
		font-size: var(--text-lg);
		color: var(--color-text);
		text-decoration: none;
		letter-spacing: 0.02em;
	}

	.wordmark:hover {
		color: var(--color-accent);
	}

	/* Desktop navigation links — hidden on mobile */
	.navLinks {
		display: none;
		align-items: center;
		gap: var(--space-4);
	}

	@media (min-width: 768px) {
		.navLinks {
			display: flex;
		}
	}

	.navLink {
		font-family: var(--font-mono);
		font-size: var(--text-sm);
		color: var(--color-text-subtle);
		text-decoration: none;
		letter-spacing: 0.02em;
		transition: color var(--transition-fast);
	}

	.navLink:hover {
		color: var(--color-text-muted);
	}

	.navLinkActive {
		color: var(--color-accent);
	}

	.right {
		display: flex;
		align-items: center;
		gap: var(--space-3);
	}

	/* Adaptive mode for themed cairn pages — inherits --cairn-* custom properties */
	.adaptive {
		background-color: var(--cairn-bg, var(--color-bg));
		border-bottom: 1px solid var(--cairn-accent, var(--color-bg-deep));
		border-bottom-color: color-mix(
			in srgb,
			var(--cairn-accent, var(--color-bg-deep)) 28%,
			transparent
		);
	}

	.adaptive .wordmark {
		color: var(--cairn-text, var(--color-text));
	}

	.adaptive .wordmark:hover {
		color: var(--cairn-accent, var(--color-accent));
	}

	.adaptive .navLink {
		color: var(--cairn-text, var(--color-text-muted));
		opacity: 0.7;
	}

	.adaptive .navLink:hover {
		opacity: 1;
		color: var(--cairn-text, var(--color-text));
	}

	.adaptive .navLinkActive {
		opacity: 1;
		color: var(--cairn-accent, var(--color-accent));
	}
</style>
