<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		label?: string;
		active?: boolean;
		removable?: boolean;
		onclick?: () => void;
		onremove?: () => void;
		children?: Snippet;
	}

	let {
		label = '',
		active = false,
		removable = false,
		onclick,
		onremove,
		children
	}: Props = $props();
</script>

{#if onclick}
	<button type="button" class="tag interactive" class:active {onclick}>
		{#if children}
			{@render children()}
		{:else}
			{label}
		{/if}
	</button>
{:else}
	<span class="tag" class:active>
		<span>
			{#if children}
				{@render children()}
			{:else}
				{label}
			{/if}
		</span>
		{#if removable}
			<button
				type="button"
				class="remove"
				onclick={() => onremove?.()}
				aria-label={label ? `Remove ${label}` : 'Remove tag'}
			>
				×
			</button>
		{/if}
	</span>
{/if}

<style>
	.tag {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		padding: var(--space-1) var(--space-3);
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		color: var(--cairn-accent, var(--color-text-muted));
		background: transparent;
		border: 1px solid var(--cairn-accent, var(--color-bg-deep));
		letter-spacing: 0.02em;
		transition:
			color var(--transition-fast),
			border-color var(--transition-fast),
			background-color var(--transition-fast);
	}

	.interactive {
		cursor: pointer;
	}

	.interactive:hover {
		color: var(--cairn-text, var(--color-text));
		border-color: var(--cairn-text, var(--color-accent));
	}

	.active {
		color: var(--cairn-bg, var(--color-bg));
		background-color: var(--cairn-accent, var(--color-accent));
		border-color: var(--cairn-accent, var(--color-accent));
	}

	.remove {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		padding: 0 2px;
		margin-left: var(--space-1);
		background: transparent;
		border: none;
		color: inherit;
		font-family: inherit;
		font-size: var(--text-sm);
		line-height: 1;
		cursor: pointer;
		opacity: 0.75;
	}

	.remove:hover {
		opacity: 1;
	}
</style>
