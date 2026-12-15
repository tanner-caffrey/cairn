<script lang="ts">
	interface Props {
		id?: string;
		name?: string;
		value?: string;
		placeholder?: string;
		label?: string;
		hint?: string;
		rows?: number;
		maxlength?: number;
		required?: boolean;
		disabled?: boolean;
		oninput?: (e: Event) => void;
		class?: string;
	}

	const fallbackId = $props.id();

	let {
		id,
		name,
		value = $bindable(''),
		placeholder,
		label,
		hint,
		rows = 4,
		maxlength,
		required = false,
		disabled = false,
		oninput,
		class: className = ''
	}: Props = $props();

	let textareaId = $derived(id ?? fallbackId);
</script>

<div class="wrapper {className}">
	{#if label}
		<label class="label" for={textareaId}>{label}</label>
	{/if}
	<textarea
		id={textareaId}
		{name}
		bind:value
		{placeholder}
		{rows}
		{maxlength}
		{required}
		{disabled}
		{oninput}
		class="textarea"
	></textarea>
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

	.textarea {
		width: 100%;
		padding: var(--space-3);
		font-family: var(--font-body);
		font-size: var(--text-base);
		color: var(--cairn-text, var(--color-text));
		background-color: transparent;
		border: 1px solid var(--cairn-accent, var(--color-text-subtle));
		transition: border-color var(--transition-base);
		line-height: 1.6;
		resize: vertical;
	}

	.textarea::placeholder {
		color: var(--cairn-accent, var(--color-text-subtle));
	}

	.textarea:focus {
		outline: none;
		border-color: var(--cairn-text, var(--color-accent));
	}

	.textarea:disabled {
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
