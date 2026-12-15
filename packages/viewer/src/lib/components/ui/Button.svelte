<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
		size?: 'sm' | 'md';
		type?: 'button' | 'submit' | 'reset';
		disabled?: boolean;
		href?: string;
		class?: string;
		title?: string;
		'aria-label'?: string;
		onclick?: (e: MouseEvent) => void;
		children?: Snippet;
	}

	let {
		variant = 'primary',
		size = 'md',
		type = 'button',
		disabled = false,
		href,
		class: className = '',
		title,
		'aria-label': ariaLabel,
		onclick,
		children
	}: Props = $props();
</script>

{#if href && !disabled}
	<a
		{href}
		class="btn {variant} {size} {className}"
		{title}
		aria-label={ariaLabel}
		{onclick}
	>
		{#if children}
			{@render children()}
		{/if}
	</a>
{:else}
	<button
		{type}
		{disabled}
		class="btn {variant} {size} {className}"
		{title}
		aria-label={ariaLabel}
		{onclick}
	>
		{#if children}
			{@render children()}
		{/if}
	</button>
{/if}

<style>
	.btn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: var(--space-2);
		font-family: var(--font-mono);
		letter-spacing: 0.03em;
		line-height: 1;
		border: 1px solid transparent;
		cursor: pointer;
		transition: all var(--transition-base);
		text-decoration: none;
		white-space: nowrap;
	}

	.md {
		padding: var(--space-3) var(--space-6);
		font-size: var(--text-sm);
	}

	.sm {
		padding: var(--space-2) var(--space-3);
		font-size: var(--text-xs);
	}

	.btn:disabled {
		opacity: 0.4;
		cursor: not-allowed;
	}

	/* Primary: warm gold fill */
	.primary {
		background-color: var(--cairn-text, var(--color-accent));
		color: var(--cairn-bg, var(--color-bg));
		border-color: var(--cairn-text, var(--color-accent));
	}

	.primary:hover:not(:disabled) {
		background-color: var(--cairn-bg, var(--color-bg));
		color: var(--cairn-text, var(--color-accent));
	}

	/* Secondary: outlined */
	.secondary {
		background-color: transparent;
		color: var(--cairn-text, var(--color-text));
		border-color: var(--cairn-accent, var(--color-text-subtle));
	}

	.secondary:hover:not(:disabled) {
		border-color: var(--cairn-text, var(--color-accent));
		color: var(--cairn-text, var(--color-accent));
	}

	/* Ghost: no border */
	.ghost {
		background-color: transparent;
		color: var(--cairn-text, var(--color-text-muted));
		border-color: transparent;
		padding: var(--space-2) var(--space-3);
	}

	.ghost:hover:not(:disabled) {
		color: var(--cairn-text, var(--color-text));
		background-color: var(--cairn-bg-subtle, var(--color-bg-subtle));
	}

	/* Danger: destructive action */
	.danger {
		background-color: transparent;
		color: var(--color-error);
		border-color: var(--color-error);
	}

	.danger:hover:not(:disabled) {
		background-color: var(--color-error);
		color: var(--color-bg);
	}
</style>
