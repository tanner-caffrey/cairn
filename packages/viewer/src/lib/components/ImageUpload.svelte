<script lang="ts">
	import type { BlobRef } from '@cairn-garden/sdk';

	interface Props {
		currentBlob?: BlobRef | null;
		existingPreviewUrl?: string | null;
		disabled?: boolean;
		onupload: (blob: BlobRef) => void;
		onremove: () => void;
	}

	let {
		currentBlob = null,
		existingPreviewUrl = null,
		disabled = false,
		onupload,
		onremove
	}: Props = $props();

	const MAX_SIZE = 1024 * 1024; // 1MB (matches /api/upload)
	const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];

	let preview = $state<string | null>(null);
	let uploading = $state(false);
	let error = $state<string | null>(null);
	let fileInput = $state<HTMLInputElement | null>(null);

	const inputId = `cairn-upload-${Math.random().toString(36).slice(2, 9)}`;

	const activePreview = $derived(preview ?? (currentBlob ? existingPreviewUrl : null));
	const hasImage = $derived(Boolean(preview || currentBlob));

	async function handleSelect(e: Event) {
		const target = e.currentTarget as HTMLInputElement;
		const file = target.files?.[0];
		if (!file) return;

		error = null;

		if (!ALLOWED_TYPES.includes(file.type)) {
			error = 'Invalid file type. Allowed: JPEG, PNG, GIF, or WebP.';
			return;
		}

		if (file.size > MAX_SIZE) {
			error = 'File too large. Maximum size is 1MB.';
			return;
		}

		const reader = new FileReader();
		reader.onload = (ev) => {
			preview = typeof ev.target?.result === 'string' ? ev.target.result : null;
		};
		reader.readAsDataURL(file);

		uploading = true;
		try {
			const formData = new FormData();
			formData.append('file', file);

			const res = await fetch('/api/upload', {
				method: 'POST',
				body: formData
			});

			const data = (await res.json().catch(() => ({}))) as {
				blob?: BlobRef;
				error?: string;
			};

			if (!res.ok || !data.blob) {
				throw new Error(data.error || 'Upload failed');
			}

			onupload(data.blob);
		} catch (err) {
			error = err instanceof Error ? err.message : 'Upload failed';
			preview = null;
			if (fileInput) {
				fileInput.value = '';
			}
		} finally {
			uploading = false;
		}
	}

	function handleRemove() {
		preview = null;
		error = null;
		if (fileInput) {
			fileInput.value = '';
		}
		onremove();
	}
</script>

<div class="upload-root">
	<input
		bind:this={fileInput}
		id={inputId}
		type="file"
		accept={ALLOWED_TYPES.join(',')}
		onchange={handleSelect}
		disabled={disabled || uploading}
		class="sr-only"
	/>

	{#if hasImage}
		<div class="preview-box">
			{#if activePreview}
				<img src={activePreview} alt="Upload preview" class="preview-image" />
			{:else}
				<div class="uploaded-placeholder">Image attached</div>
			{/if}

			<button
				type="button"
				class="remove-btn"
				onclick={handleRemove}
				disabled={disabled || uploading}
			>
				Remove
			</button>
		</div>
	{:else}
		<label
			for={inputId}
			class="dropzone"
			class:dropzone-disabled={disabled || uploading}
		>
			<span class="dropzone-title">
				{uploading ? 'Uploading...' : 'Click to add an image'}
			</span>
			<span class="dropzone-hint">JPEG, PNG, GIF, or WebP (max 1MB)</span>
		</label>
	{/if}

	{#if error}
		<div class="upload-error" role="alert">{error}</div>
	{/if}
</div>

<style>
	.upload-root {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
	}

	.preview-box {
		position: relative;
		border: 1px solid var(--cairn-accent, var(--color-bg-deep));
		background: var(--cairn-bg, var(--color-bg));
		padding: var(--space-2);
	}

	.preview-image {
		max-width: 100%;
		max-height: 220px;
		display: block;
		object-fit: contain;
	}

	.uploaded-placeholder {
		padding: var(--space-4);
		text-align: center;
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		color: var(--cairn-accent, var(--color-text-muted));
	}

	.remove-btn {
		position: absolute;
		top: var(--space-2);
		right: var(--space-2);
		padding: var(--space-1) var(--space-2);
		border: 1px solid var(--cairn-accent, var(--color-bg-deep));
		background: var(--cairn-bg, var(--color-bg));
		color: var(--cairn-text, var(--color-text));
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		cursor: pointer;
	}

	.remove-btn:disabled {
		opacity: 0.4;
		cursor: not-allowed;
	}

	.dropzone {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: var(--space-2);
		padding: var(--space-6);
		border: 1px dashed var(--cairn-accent, var(--color-text-subtle));
		cursor: pointer;
		transition: border-color var(--transition-fast);
	}

	.dropzone:hover {
		border-color: var(--cairn-text, var(--color-accent));
	}

	.dropzone-disabled {
		opacity: 0.5;
		cursor: not-allowed;
	}

	.dropzone-title {
		font-family: var(--font-mono);
		font-size: var(--text-sm);
		color: var(--cairn-text, var(--color-text));
	}

	.dropzone-hint {
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		color: var(--cairn-accent, var(--color-text-muted));
	}

	.upload-error {
		padding: var(--space-2) var(--space-3);
		border: 1px solid var(--color-error);
		color: var(--color-error);
		font-size: var(--text-sm);
	}
</style>
