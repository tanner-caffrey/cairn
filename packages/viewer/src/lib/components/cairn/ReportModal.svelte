<script lang="ts">
	import Button from '$lib/components/ui/Button.svelte';
	import TextArea from '$lib/components/ui/TextArea.svelte';

	interface Props {
		open: boolean;
		targetType?: 'cairn' | 'creator';
		target: string;
		targetLabel: string;
		onclose: () => void;
	}

	let {
		open,
		targetType = 'cairn',
		target,
		targetLabel,
		onclose
	}: Props = $props();

	const REASONS = [
		'Spam or abusive content',
		'Harassment or hate speech',
		'Non-consensual or harmful content',
		'Impersonation or misleading link',
		'Other'
	] as const;

	let reason = $state<string>(REASONS[0]);
	let details = $state('');
	let submitting = $state(false);
	let submitted = $state(false);
	let error = $state<string | null>(null);

	function handleClose() {
		error = null;
		submitted = false;
		details = '';
		reason = REASONS[0];
		onclose();
	}

	function handleKeydown(e: KeyboardEvent) {
		if (open && e.key === 'Escape') {
			handleClose();
		}
	}

	async function handleSubmit(e: SubmitEvent) {
		e.preventDefault();
		submitting = true;
		error = null;

		try {
			const res = await fetch('/api/reports', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					targetType,
					target,
					reason,
					details: details.trim() || undefined
				})
			});

			const data = (await res.json().catch(() => ({}))) as { error?: string };
			if (!res.ok) {
				throw new Error(data.error || 'Could not submit report');
			}

			submitted = true;
		} catch (err) {
			error = err instanceof Error ? err.message : 'Something went wrong';
		} finally {
			submitting = false;
		}
	}
</script>

<svelte:window onkeydown={handleKeydown} />

{#if open}
	<div
		class="backdrop"
		role="dialog"
		aria-modal="true"
		aria-labelledby="report-modal-title"
	>
		<button
			type="button"
			class="backdrop-dismiss"
			aria-label="Close report dialog"
			onclick={handleClose}
		></button>
		<div class="modal">
			<div class="modal-header">
				<h2 id="report-modal-title" class="modal-title">Report cairn</h2>
				<button
					type="button"
					class="close-btn"
					aria-label="Close"
					onclick={handleClose}
				>
					✕
				</button>
			</div>

			{#if submitted}
				<div class="submitted">
					<p class="submitted-text">
						Thank you. Your report for <strong>{targetLabel}</strong> has been received
						for review by cairn.garden moderators.
					</p>
					<p class="meta">
						Moderation on cairn.garden hides content from this viewer and discovery index.
					</p>
					<div class="actions">
						<Button type="button" variant="secondary" onclick={handleClose}>
							Close
						</Button>
					</div>
				</div>
			{:else}
				<form class="form" onsubmit={handleSubmit}>
					<p class="intro">
						Reporting <strong>{targetLabel}</strong> sends a notice to cairn.garden
						administrators to review whether it should be hidden from this viewer.
					</p>

					{#if error}
						<div class="error" role="alert">{error}</div>
					{/if}

					<div class="field">
						<span class="field-label">Reason</span>
						<div class="reason-list">
							{#each REASONS as option (option)}
								<label class="reason-option">
									<input
										type="radio"
										name="report-reason"
										value={option}
										bind:group={reason}
										disabled={submitting}
									/>
									<span>{option}</span>
								</label>
							{/each}
						</div>
					</div>

					<TextArea
						label="Additional context (optional)"
						bind:value={details}
						placeholder="Share any context that helps moderators review this report..."
						rows={3}
						maxlength={500}
						disabled={submitting}
					/>

					<div class="actions">
						<Button type="submit" variant="primary" disabled={submitting}>
							{submitting ? 'Submitting...' : 'Submit report'}
						</Button>
						<Button
							type="button"
							variant="ghost"
							onclick={handleClose}
							disabled={submitting}
						>
							Cancel
						</Button>
					</div>
				</form>
			{/if}
		</div>
	</div>
{/if}

<style>
	.backdrop {
		position: fixed;
		inset: 0;
		z-index: 60;
		display: flex;
		align-items: center;
		justify-content: center;
		padding: var(--space-4);
		background: rgba(12, 18, 14, 0.72);
	}

	.backdrop-dismiss {
		position: fixed;
		inset: 0;
		border: none;
		background: transparent;
		cursor: default;
	}

	.modal {
		position: relative;
		z-index: 1;
		width: 100%;
		max-width: 28rem;
		padding: var(--space-6);
		background: var(--color-bg);
		color: var(--color-text);
		border: 1px solid var(--color-bg-deep);
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
	}

	.modal-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
	}

	.modal-title {
		font-size: var(--text-xl);
		color: var(--color-text);
		margin: 0;
	}

	.close-btn {
		background: transparent;
		border: none;
		color: var(--color-text-muted);
		font-size: var(--text-base);
		cursor: pointer;
		padding: var(--space-1) var(--space-2);
	}

	.close-btn:hover {
		color: var(--color-text);
	}

	.intro,
	.submitted-text {
		margin: 0;
		font-size: var(--text-sm);
		color: var(--color-text-muted);
		line-height: 1.6;
	}

	.form,
	.submitted {
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
	}

	.field {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
	}

	.field-label {
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		color: var(--color-text-muted);
		text-transform: uppercase;
		letter-spacing: 0.04em;
	}

	.reason-list {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
	}

	.reason-option {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		font-size: var(--text-sm);
		color: var(--color-text);
		cursor: pointer;
	}

	.reason-option input {
		accent-color: var(--color-accent);
	}

	.error {
		padding: var(--space-2) var(--space-3);
		border: 1px solid var(--color-error);
		color: var(--color-error);
		font-size: var(--text-sm);
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
</style>
