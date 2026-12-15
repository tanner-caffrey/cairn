<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import type { BlobRef, CharmConfig, CharmRecord, TokenConfig } from '@cairn-garden/sdk';
	import Button from '$lib/components/ui/Button.svelte';
	import Input from '$lib/components/ui/Input.svelte';
	import TextArea from '$lib/components/ui/TextArea.svelte';
	import ImageUpload from '$lib/components/ImageUpload.svelte';

	const SYMBOL_OPTIONS = [
		{ value: 'stone', label: 'Stone', icon: '●' },
		{ value: 'flower', label: 'Flower', icon: '✿' },
		{ value: 'candle', label: 'Candle', icon: '◉' },
		{ value: 'leaf', label: 'Leaf', icon: '❧' }
	] as const;

	function getSymbolDisplay(value: string) {
		const found = SYMBOL_OPTIONS.find((s) => s.value === value.toLowerCase());
		if (found) return found;
		return {
			value,
			label: value.charAt(0).toUpperCase() + value.slice(1),
			icon: '✦'
		};
	}

	interface GrantedCharm {
		text?: string;
		symbol?: string;
	}

	interface Props {
		cairnUri: string;
		charmConfig?: CharmConfig;
		tokenConfig?: TokenConfig;
		allowPrivateTokens?: boolean;
		hasPrivateTokensSpace?: boolean;
		isLoggedIn: boolean;
		hasVisited: boolean;
		initialVisitUri?: string | null;
		currentCharm?: CharmRecord | null;
		currentPrivateCharm?: CharmRecord | null;
		spacesSupported?: boolean;
	}

	let {
		cairnUri,
		charmConfig,
		tokenConfig,
		allowPrivateTokens = false,
		hasPrivateTokensSpace = false,
		isLoggedIn,
		hasVisited,
		initialVisitUri = null,
		currentCharm = null,
		currentPrivateCharm = null,
		spacesSupported = false
	}: Props = $props();

	const defaultSymbol = $derived(tokenConfig?.defaultSymbol || 'stone');
	const visitorChoosesSymbol = $derived(tokenConfig?.visitorChoosesSymbol !== false);
	const allowText = $derived(tokenConfig?.allowText !== false);
	const allowImage = $derived(tokenConfig?.allowImage === true);
	const allowLink = $derived(tokenConfig?.allowLink === true);
	const canSendPrivateNote = $derived(
		Boolean(allowPrivateTokens && hasPrivateTokensSpace && spacesSupported)
	);

	let isOnline = $state(true);
	let visitedOverride = $state(false);
	let visitUriOverride = $state<string | null>(null);
	const visited = $derived(visitedOverride || hasVisited);
	const visitUri = $derived(visitUriOverride ?? initialVisitUri);
	let isPrivateVisit = $state(false);
	let reflection = $state('');

	let selectedSymbolOverride = $state<string | null>(null);
	const selectedSymbol = $derived(selectedSymbolOverride ?? defaultSymbol);
	let tokenText = $state('');
	let tokenImage = $state<BlobRef | null>(null);
	let imageAlt = $state('');
	let tokenLink = $state('');
	let isPrivateForRaiser = $state(false);
	let uploadResetKey = $state(0);

	let carriedPublicOverride = $state<string | null>(null);
	let carriedPrivateOverride = $state<string | null>(null);
	const carriedPublicCharmCairn = $derived(
		carriedPublicOverride ?? currentCharm?.value.cairn ?? null
	);
	const carriedPrivateCharmCairn = $derived(
		carriedPrivateOverride ?? currentPrivateCharm?.value.cairn ?? null
	);
	let privateCharm = $state(false);
	let acceptReplacementCharm = $state(false);
	let charmGranted = $state<GrantedCharm | null>(null);
	let charmWasPrivate = $state(false);

	let visiting = $state(false);
	let submittingToken = $state(false);
	let tokenNotice = $state<string | null>(null);
	let error = $state<string | null>(null);

	$effect(() => {
		if (typeof window === 'undefined') return;
		isOnline = navigator.onLine;
		const onOnline = () => (isOnline = true);
		const onOffline = () => (isOnline = false);
		window.addEventListener('online', onOnline);
		window.addEventListener('offline', onOffline);
		return () => {
			window.removeEventListener('online', onOnline);
			window.removeEventListener('offline', onOffline);
		};
	});

	const activeCarriedCharm = $derived(
		privateCharm && spacesSupported ? currentPrivateCharm : currentCharm
	);
	const activeCarriedCharmCairn = $derived(
		privateCharm && spacesSupported ? carriedPrivateCharmCairn : carriedPublicCharmCairn
	);
	const hasDifferentCharm = $derived(
		Boolean(charmConfig?.enabled) &&
			Boolean(activeCarriedCharmCairn) &&
			activeCarriedCharmCairn !== cairnUri
	);
	const shouldAcceptCharm = $derived(hasDifferentCharm ? acceptReplacementCharm : true);
	const busy = $derived(visiting || submittingToken);
	const fixedSymbolDisplay = $derived(getSymbolDisplay(defaultSymbol));

	async function handleMarkVisit() {
		visiting = true;
		error = null;
		tokenNotice = null;

		try {
			const res = await fetch('/api/cairns/visit', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					cairnUri,
					acceptCharm: shouldAcceptCharm,
					isPrivate: isPrivateVisit && spacesSupported,
					reflection: isPrivateVisit && spacesSupported ? reflection.trim() || undefined : undefined,
					privateCharm: privateCharm && spacesSupported
				})
			});

			const data = (await res.json().catch(() => ({}))) as {
				visit?: { uri?: string };
				isPrivate?: boolean;
				charmGranted?: GrantedCharm;
				error?: string;
			};

			if (!res.ok) {
				throw new Error(data.error || 'Could not record visit');
			}

			if (data.visit?.uri) {
				visitUriOverride = data.visit.uri;
			}
			visitedOverride = true;
			reflection = '';

			if (data.charmGranted) {
				charmGranted = data.charmGranted;
				charmWasPrivate = Boolean(privateCharm && spacesSupported);
				if (charmWasPrivate) {
					carriedPrivateOverride = cairnUri;
				} else {
					carriedPublicOverride = cairnUri;
				}
				acceptReplacementCharm = false;
			}

			await invalidateAll();
		} catch (err) {
			error = err instanceof Error ? err.message : 'Something went wrong';
		} finally {
			visiting = false;
		}
	}

	async function handleLeaveToken(e: SubmitEvent) {
		e.preventDefault();
		error = null;
		tokenNotice = null;

		const trimmedText = allowText ? tokenText.trim() : '';
		const trimmedLink = allowLink ? tokenLink.trim() : '';
		const activeSymbol = visitorChoosesSymbol ? selectedSymbol : defaultSymbol;

		if (allowImage && tokenImage && trimmedLink) {
			error = 'Attach either an image or a link for a single token.';
			return;
		}

		if (trimmedLink) {
			try {
				const parsed = new URL(trimmedLink);
				if (parsed.protocol !== 'https:') {
					error = 'Links must begin with https://';
					return;
				}
			} catch {
				error = 'Please enter a valid https:// URL.';
				return;
			}
		}

		let content: Record<string, unknown>;
		if (allowImage && tokenImage) {
			content = {
				$type: 'image',
				image: tokenImage,
				...(imageAlt.trim() ? { alt: imageAlt.trim() } : {}),
				...(trimmedText ? { text: trimmedText } : {}),
				symbol: activeSymbol
			};
		} else if (trimmedLink) {
			content = {
				$type: 'link',
				url: trimmedLink,
				...(trimmedText ? { text: trimmedText } : {}),
				symbol: activeSymbol
			};
		} else if (trimmedText) {
			content = {
				$type: 'text',
				text: trimmedText,
				symbol: activeSymbol
			};
		} else {
			content = {
				$type: 'symbol',
				symbol: activeSymbol
			};
		}

		submittingToken = true;
		try {
			const sendPrivateNote = Boolean(isPrivateForRaiser && canSendPrivateNote);
			const res = await fetch('/api/cairns/token', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					cairnUri,
					...(visitUri ? { visitUri } : {}),
					content,
					acceptCharm: shouldAcceptCharm,
					isPrivateForRaiser: sendPrivateNote,
					isPrivateVisit: isPrivateVisit && spacesSupported,
					privateCharm: privateCharm && spacesSupported
				})
			});

			const data = (await res.json().catch(() => ({}))) as {
				visit?: { uri?: string };
				isPrivateForRaiser?: boolean;
				charmGranted?: GrantedCharm;
				error?: string;
			};

			if (!res.ok) {
				throw new Error(data.error || 'Failed to leave token');
			}

			if (data.visit?.uri) {
				visitUriOverride = data.visit.uri;
			}
			visitedOverride = true;
			tokenText = '';
			tokenLink = '';
			tokenImage = null;
			imageAlt = '';
			uploadResetKey += 1;
			tokenNotice = data.isPrivateForRaiser
				? 'Your private note has been left for the cairn keeper.'
				: 'Your token has been placed.';

			if (data.charmGranted) {
				charmGranted = data.charmGranted;
				charmWasPrivate = Boolean(privateCharm && spacesSupported);
				if (charmWasPrivate) {
					carriedPrivateOverride = cairnUri;
				} else {
					carriedPublicOverride = cairnUri;
				}
				acceptReplacementCharm = false;
			}

			await invalidateAll();
		} catch (err) {
			error = err instanceof Error ? err.message : 'Something went wrong';
		} finally {
			submittingToken = false;
		}
	}
</script>

{#if !isOnline}
	<div class="card notice-center">
		<p>You&apos;re offline. Connect to visit this cairn.</p>
	</div>
{:else if !isLoggedIn}
	<div class="card notice-center">
		<p>Sign in with your ATProto account to mark a visit or leave a token.</p>
		<Button href="/login" variant="secondary">Sign in</Button>
	</div>
{:else}
	<div class="card">
		<!-- Quiet Visit Row -->
		<div class="visit-block">
			<div class="visit-row">
				<div class="visit-status">
					<p class="visit-label">
						{visited ? 'You have visited this cairn.' : 'Mark your arrival'}
					</p>
					<p class="visit-hint">
						{#if visited}
							Recorded in your ATProto repository.
						{:else}
							Leaving a token also marks your visit.
						{/if}
					</p>
				</div>

				{#if visited}
					<span class="visited-badge" aria-live="polite">Visited ✓</span>
				{:else}
					<Button type="button" variant="secondary" onclick={handleMarkVisit} disabled={busy}>
						{visiting ? 'Marking...' : 'Mark visit'}
					</Button>
				{/if}
			</div>

			{#if !visited}
				{#if spacesSupported}
					<div class="space-option">
						<label class="checkbox-label">
							<input
								type="checkbox"
								class="checkbox"
								bind:checked={isPrivateVisit}
								disabled={busy}
							/>
							<span>Keep visit private in my journal</span>
						</label>
						{#if isPrivateVisit}
							<div class="reflection-field">
								<TextArea
									label="Personal reflection (optional, private)"
									bind:value={reflection}
									placeholder="A quiet note kept only in your personal journal Space..."
									rows={2}
									maxlength={1000}
									disabled={busy}
								/>
							</div>
						{/if}
					</div>
				{:else}
					<p class="spaces-note">
						Private journal visits require a PDS with ATProto Spaces support.
					</p>
				{/if}
			{/if}
		</div>

		<!-- Charm privacy & replacement opt-in -->
		{#if charmConfig?.enabled && (hasDifferentCharm || spacesSupported)}
			<div class="charm-options">
				{#if hasDifferentCharm}
					<label class="checkbox-label">
						<input
							type="checkbox"
							class="checkbox"
							bind:checked={acceptReplacementCharm}
							disabled={busy}
						/>
						<span>Accept this cairn&apos;s charm (archives your current charm)</span>
					</label>
					{#if activeCarriedCharm}
						<p class="current-charm-note">
							Carrying: {activeCarriedCharm.value.content?.symbol || '✦'}
							{activeCarriedCharm.value.content?.text || 'a charm'}
						</p>
					{/if}
				{/if}

				{#if spacesSupported}
					<label class="checkbox-label">
						<input
							type="checkbox"
							class="checkbox"
							bind:checked={privateCharm}
							disabled={busy}
						/>
						<span>Keep charm private in my journal</span>
					</label>
				{/if}
			</div>
		{/if}

		<!-- Calm inline charm granted banner -->
		{#if charmGranted}
			<div class="charm-banner" role="status" aria-live="polite">
				<span class="charm-banner-icon">
					{charmGranted.symbol || charmConfig?.symbol || '✦'}
				</span>
				<div class="charm-banner-body">
					<p class="charm-banner-label">
						{charmWasPrivate ? 'Private charm received' : 'Charm received'}
					</p>
					<p class="charm-banner-text">
						{charmGranted.text ||
							charmConfig?.text ||
							"You now carry this cairn's charm."}
					</p>
				</div>
			</div>
		{/if}

		{#if error}
			<div class="error" role="alert">{error}</div>
		{/if}

		{#if tokenNotice}
			<div class="notice" role="status" aria-live="polite">{tokenNotice}</div>
		{/if}

		<!-- Inline Leave a Token Composer -->
		<form class="composer" onsubmit={handleLeaveToken}>
			<div class="composer-header">
				<h2 class="composer-title">Leave a token</h2>
				{#if tokenConfig?.prompt}
					<p class="composer-prompt">{tokenConfig.prompt}</p>
				{/if}
			</div>

			{#if visitorChoosesSymbol}
				<div class="field-group">
					<span class="field-label">Symbol</span>
					<div class="symbol-grid" role="radiogroup" aria-label="Token symbol">
						{#each SYMBOL_OPTIONS as option (option.value)}
							{@const isSelected = selectedSymbol === option.value}
							<button
								type="button"
								role="radio"
								aria-checked={isSelected}
								disabled={busy}
								class="symbol-option"
								class:symbol-option-selected={isSelected}
								onclick={() => (selectedSymbolOverride = option.value)}
							>
								<span aria-hidden="true">{option.icon}</span>
								<span>{option.label}</span>
							</button>
						{/each}
					</div>
				</div>
			{:else}
				<p class="fixed-symbol">
					Token symbol: {fixedSymbolDisplay.icon} {fixedSymbolDisplay.label}
				</p>
			{/if}

			{#if allowText}
				<TextArea
					label="Note (optional)"
					bind:value={tokenText}
					placeholder={tokenConfig?.prompt || 'Leave a quiet note...'}
					rows={3}
					maxlength={1000}
					disabled={busy}
				/>
			{/if}

			{#if allowImage}
				<div class="field-group">
					<span class="field-label">Image (optional)</span>
					{#key uploadResetKey}
						<ImageUpload
							currentBlob={tokenImage}
							onupload={(blob) => {
								tokenImage = blob;
								error = null;
							}}
							onremove={() => {
								tokenImage = null;
								imageAlt = '';
							}}
							disabled={busy}
						/>
					{/key}
					{#if tokenImage}
						<Input
							label="Image description (optional)"
							bind:value={imageAlt}
							placeholder="Describe this image for visitors..."
							maxlength={300}
							disabled={busy}
						/>
					{/if}
				</div>
			{/if}

			{#if allowLink}
				<Input
					label="Link (optional)"
					type="url"
					bind:value={tokenLink}
					placeholder="https://..."
					disabled={busy}
				/>
			{/if}

			{#if allowPrivateTokens}
				{#if canSendPrivateNote}
					<label class="checkbox-label">
						<input
							type="checkbox"
							class="checkbox"
							bind:checked={isPrivateForRaiser}
							disabled={busy}
						/>
						<span>Private note for raiser only (stored in the keeper&apos;s private Space)</span>
					</label>
				{:else if !spacesSupported}
					<p class="spaces-note">
						This cairn accepts raiser-only private notes from accounts on Spaces-enabled PDSs.
					</p>
				{/if}
			{/if}

			<div class="composer-actions">
				<Button type="submit" disabled={busy}>
					{#if submittingToken}
						Leaving token...
					{:else if isPrivateForRaiser && canSendPrivateNote}
						Leave private note
					{:else}
						Leave a token
					{/if}
				</Button>
				<span class="visit-hint">
					{isPrivateForRaiser && canSendPrivateNote
						? 'Visible only to you and the keeper'
						: 'Stored in your ATProto repo'}
				</span>
			</div>
		</form>
	</div>
{/if}

<style>
	.card {
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
		padding: var(--space-4);
		border: 1px solid color-mix(in srgb, var(--cairn-accent, var(--color-bg-deep)) 40%, transparent);
	}

	.notice-center {
		align-items: center;
		text-align: center;
		padding: var(--space-6);
		color: var(--cairn-accent, var(--color-text-muted));
		font-size: var(--text-sm);
	}

	.notice-center p {
		margin: 0;
	}

	.visit-block {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		padding-bottom: var(--space-4);
		border-bottom: 1px solid
			color-mix(in srgb, var(--cairn-accent, var(--color-bg-deep)) 28%, transparent);
	}

	.visit-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
	}

	.visit-status {
		display: flex;
		flex-direction: column;
		gap: var(--space-1);
	}

	.visit-label {
		margin: 0;
		font-size: var(--text-sm);
		color: var(--cairn-text, var(--color-text));
	}

	.visit-hint {
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		color: var(--cairn-accent, var(--color-text-muted));
		margin: 0;
	}

	.visited-badge {
		display: inline-flex;
		align-items: center;
		padding: var(--space-2) var(--space-3);
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		color: var(--cairn-text, var(--color-text));
		border: 1px solid var(--cairn-accent, var(--color-accent));
		letter-spacing: 0.03em;
	}

	.space-option {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
	}

	.reflection-field {
		padding-left: var(--space-6);
	}

	.spaces-note {
		margin: 0;
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		color: var(--cairn-accent, var(--color-text-muted));
		opacity: 0.8;
	}

	.charm-options {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
		padding: var(--space-3);
		border: 1px solid color-mix(in srgb, var(--cairn-accent, var(--color-bg-deep)) 35%, transparent);
	}

	.checkbox-label {
		display: flex;
		align-items: flex-start;
		gap: var(--space-2);
		cursor: pointer;
		font-size: var(--text-sm);
		color: var(--cairn-text, var(--color-text));
		line-height: 1.4;
	}

	.checkbox {
		margin-top: 0.2rem;
		accent-color: var(--cairn-accent, var(--color-accent));
		cursor: pointer;
	}

	.current-charm-note {
		margin: 0;
		padding-left: var(--space-6);
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		color: var(--cairn-accent, var(--color-text-muted));
	}

	.charm-banner {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		padding: var(--space-3) var(--space-4);
		border: 1px solid var(--cairn-accent, var(--color-accent));
		background-color: color-mix(in srgb, var(--cairn-accent, var(--color-accent)) 10%, transparent);
	}

	.charm-banner-icon {
		font-size: var(--text-xl);
		line-height: 1;
	}

	.charm-banner-body {
		display: flex;
		flex-direction: column;
		gap: var(--space-1);
	}

	.charm-banner-label {
		margin: 0;
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		color: var(--cairn-accent, var(--color-accent));
		text-transform: uppercase;
		letter-spacing: 0.04em;
	}

	.charm-banner-text {
		margin: 0;
		font-size: var(--text-sm);
		color: var(--cairn-text, var(--color-text));
	}

	.error {
		padding: var(--space-3);
		border: 1px solid var(--color-error);
		color: var(--color-error);
		font-size: var(--text-sm);
	}

	.notice {
		padding: var(--space-2) var(--space-3);
		border: 1px solid var(--cairn-accent, var(--color-success));
		color: var(--cairn-text, var(--color-text));
		font-family: var(--font-mono);
		font-size: var(--text-xs);
	}

	.composer {
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
	}

	.composer-header {
		display: flex;
		flex-direction: column;
		gap: var(--space-1);
	}

	.composer-title {
		font-size: var(--text-lg);
		color: var(--cairn-text, var(--color-text));
		margin: 0;
	}

	.composer-prompt {
		margin: 0;
		font-size: var(--text-sm);
		color: var(--cairn-accent, var(--color-text-muted));
	}

	.field-group {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
	}

	.field-label {
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		color: var(--cairn-accent, var(--color-text-muted));
		letter-spacing: 0.04em;
		text-transform: uppercase;
	}

	.symbol-grid {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: var(--space-2);
	}

	@media (max-width: 480px) {
		.symbol-grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	.symbol-option {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: var(--space-2);
		padding: var(--space-2) var(--space-3);
		background: transparent;
		color: var(--cairn-text, var(--color-text));
		border: 1px solid color-mix(in srgb, var(--cairn-accent, var(--color-bg-deep)) 40%, transparent);
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		cursor: pointer;
		opacity: 0.75;
		transition: all var(--transition-fast);
	}

	.symbol-option:hover:not(:disabled) {
		opacity: 1;
		border-color: var(--cairn-accent, var(--color-accent));
	}

	.symbol-option-selected {
		opacity: 1;
		border-color: var(--cairn-text, var(--color-accent));
		background-color: color-mix(in srgb, var(--cairn-accent, var(--color-accent)) 14%, transparent);
	}

	.symbol-option:disabled {
		opacity: 0.4;
		cursor: not-allowed;
	}

	.fixed-symbol {
		margin: 0;
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		color: var(--cairn-accent, var(--color-text-muted));
	}

	.composer-actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
	}
</style>
