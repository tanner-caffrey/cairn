<script lang="ts">
	import type { HTMLInputAttributes } from 'svelte/elements';

	interface Props {
		id?: string;
		name?: string;
		type?: string;
		value?: string;
		placeholder?: string;
		label?: string;
		hint?: string;
		required?: boolean;
		disabled?: boolean;
		maxlength?: number;
		autocomplete?: HTMLInputAttributes['autocomplete'];
		oninput?: (e: Event) => void;
		class?: string;
	}

	const fallbackId = $props.id();

	let {
		id,
		name,
		type = 'text',
		value = $bindable(''),
		placeholder,
		label,
		hint,
		required = false,
		disabled = false,
		maxlength,
		autocomplete,
		oninput,
		class: className = ''
	}: Props = $props();

	let inputId = $derived(id ?? fallbackId);
</script>

<div class="wrapper {className}">
	{#if label}
		<label class="label" for={inputId}>{label}</label>
	{/if}
	<input
		id={inputId}
		{name}
		{type}
		bind:value
		{placeholder}
		{required}
		{disabled}
		{maxlength}
		{autocomplete}
		{oninput}
		class="input"
	/>
	{#if hint}
		<p class="hint">{hint}</p>
	{/if}
</div>

<style>
	.wrapper {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
	}

	.label {
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		color: var(--cairn-accent, var(--color-text-muted));
		letter-spacing: 0.04em;
		text-transform: uppercase;
	}

	.input {
		width: 100%;
		padding: var(--space-3);
		font-family: var(--font-body);
		font-size: var(--text-base);
		color: var(--cairn-text, var(--color-text));
		background-color: transparent;
		border: 1px solid var(--cairn-accent, var(--color-text-subtle));
		transition: border-color var(--transition-base);
		line-height: 1.5;
	}

	.input::placeholder {
		color: var(--cairn-accent, var(--color-text-subtle));
	}

	.input:focus {
		outline: none;
		border-color: var(--cairn-text, var(--color-accent));
	}

	.input:disabled {
		opacity: 0.4;
		cursor: not-allowed;
	}

	.hint {
		margin: 0;
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		color: var(--color-text-subtle);
	}
</style>
