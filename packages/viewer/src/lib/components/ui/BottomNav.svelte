<script lang="ts">
	import { page } from '$app/state';

	interface Props {
		currentPath?: string;
	}

	let { currentPath }: Props = $props();

	let activePath = $derived(currentPath ?? page.url.pathname);

	const tabs = [
		{ href: '/', label: 'Trail', icon: '◇' },
		{ href: '/journal', label: 'Journal', icon: '◈' },
		{ href: '/raise', label: 'Raise', icon: '+' }
	] as const;

	function isActive(href: string, path: string): boolean {
		return href === '/' ? path === '/' : path.startsWith(href);
	}
</script>

<div class="spacer" aria-hidden="true"></div>
<nav class="nav" aria-label="Mobile navigation">
	{#each tabs as tab (tab.href)}
		<a href={tab.href} class="tab" class:active={isActive(tab.href, activePath)}>
			<span class="icon" aria-hidden="true">{tab.icon}</span>
			<span>{tab.label}</span>
		</a>
	{/each}
</nav>

<style>
	.nav {
		position: fixed;
		bottom: 0;
		left: 0;
		right: 0;
		display: flex;
		align-items: stretch;
		background-color: var(--color-bg);
		border-top: 1px solid var(--color-bg-deep);
		z-index: 50;
		padding-bottom: env(safe-area-inset-bottom, 0);
	}

	.tab {
		flex: 1;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: var(--space-1);
		padding: var(--space-2) var(--space-1);
		text-decoration: none;
		color: var(--color-text-subtle);
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		letter-spacing: 0.03em;
		transition: color var(--transition-fast);
	}

	.tab:hover {
		color: var(--color-text-muted);
	}

	.active {
		color: var(--color-accent);
	}

	.icon {
		font-size: var(--text-lg);
		line-height: 1;
	}

	/* Spacer to prevent content from hiding behind fixed nav */
	.spacer {
		height: calc(3.5rem + env(safe-area-inset-bottom, 0));
	}

	/* Hide bottom nav on desktop — NavBar shows inline links instead */
	@media (min-width: 768px) {
		.nav,
		.spacer {
			display: none;
		}
	}
</style>
