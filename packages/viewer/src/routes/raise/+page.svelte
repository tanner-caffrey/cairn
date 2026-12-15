<script lang="ts">
	import { goto } from '$app/navigation';
	import type { PageData } from './$types';
	import NavBar from '$lib/components/ui/NavBar.svelte';
	import BottomNav from '$lib/components/ui/BottomNav.svelte';
	import Button from '$lib/components/ui/Button.svelte';
	import CairnFormFields, {
		applyStarterTemplateToState,
		buildCairnPayload,
		createInitialCairnFormState,
		parseInitialMembers,
		type CairnFormState
	} from '$lib/components/cairn/CairnFormFields.svelte';
	import {
		STARTER_TEMPLATES,
		type StarterTemplate,
		type StarterTemplateId
	} from '$lib/starter-templates';

	let { data }: { data: PageData } = $props();

	let selectedTemplateId = $state<StarterTemplateId | 'custom'>('custom');
	let formState = $state<CairnFormState>(createInitialCairnFormState());
	let submitting = $state(false);
	let error = $state<string | null>(null);

	function applyTemplate(template: StarterTemplate) {
		selectedTemplateId = template.id;
		formState = applyStarterTemplateToState(formState, template);
		if (template.defaults.visibility === 'private' && !data.spacesSupported) {
			formState.visibility = 'unlisted';
		}
	}

	function resetToCustom() {
		selectedTemplateId = 'custom';
		const title = formState.title;
		const name = formState.name;
		const description = formState.description;
		formState = {
			...createInitialCairnFormState(),
			title,
			name,
			description
		};
	}

	async function handleSubmit(e: SubmitEvent) {
		e.preventDefault();
		error = null;

		const trimmedTitle = formState.title.trim();
		const trimmedName = formState.name.trim().toLowerCase();
		if (!trimmedTitle || !trimmedName) {
			error = 'Title and URL slug are required.';
			return;
		}

		submitting = true;
		try {
			const payload = {
				...buildCairnPayload(formState),
				name: trimmedName,
				...(formState.visibility === 'private'
					? { memberDids: parseInitialMembers(formState.initialMembersText) }
					: {})
			};

			const res = await fetch('/api/cairns/create', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(payload)
			});

			const result = (await res.json().catch(() => ({}))) as {
				cairn?: { name?: string };
				error?: string;
			};

			if (!res.ok) {
				throw new Error(result.error || 'Could not raise cairn');
			}

			const slug = result.cairn?.name || trimmedName;
			await goto(
				`/c/${encodeURIComponent(data.userIdentifier)}/${encodeURIComponent(slug)}`
			);
		} catch (err) {
			error = err instanceof Error ? err.message : 'Something went wrong';
		} finally {
			submitting = false;
		}
	}
</script>

<svelte:head>
	<title>Raise a Cairn | Cairn</title>
	<meta name="description" content="Raise a new digital shrine, memorial, or landmark on ATProto." />
</svelte:head>

<div class="page">
	<NavBar showNav session={data.session} />

	<main class="page-content">
		<div class="raise-wrap">
			<header class="page-header">
				<span class="meta">RAISE A CAIRN</span>
				<h1 class="page-title">Mark a place worth pausing for</h1>
				<p class="page-intro">
					Your cairn lives directly in your ATProto repository — with its own palette,
					token rules, moderation controls, and printable QR/NFC link.
				</p>
			</header>

			{#if !data.canRaise}
				<section class="allowlist-card" aria-label="Raiser access notice">
					<h2 class="allowlist-title">Raising is currently invite-only</h2>
					<p class="allowlist-body">
						Any ATProto account can explore the Trail, visit cairns, leave tokens, and
						carry charms. Raising new cairns is currently open to early stewards on the
						allowlist while we grow the garden carefully.
					</p>
					<div class="allowlist-actions">
						<Button href="/" variant="primary">Explore the Trail</Button>
						<Button href="/journal" variant="secondary">Open Journal</Button>
					</div>
				</section>
			{:else}
				<!-- Starter Templates Bar -->
				<section class="templates-section" aria-label="Starter templates">
					<div class="templates-header">
						<h2 class="templates-title">Start from a template</h2>
						<span class="meta">Optional — prefills theme, tokens &amp; privacy</span>
					</div>

					<div class="templates-grid">
						<button
							type="button"
							class="template-card"
							class:template-card-active={selectedTemplateId === 'custom'}
							disabled={submitting}
							onclick={resetToCustom}
						>
							<span class="template-symbol" aria-hidden="true">✦</span>
							<span class="template-name">Blank / Custom</span>
							<span class="template-tagline">
								Start with calm Moss &amp; Stone defaults and tune every detail.
							</span>
						</button>

						{#each STARTER_TEMPLATES as template (template.id)}
							<button
								type="button"
								class="template-card"
								class:template-card-active={selectedTemplateId === template.id}
								disabled={submitting}
								onclick={() => applyTemplate(template)}
							>
								<span class="template-symbol" aria-hidden="true">{template.symbol}</span>
								<span class="template-name">{template.name}</span>
								<span class="template-tagline">{template.tagline}</span>
							</button>
						{/each}
					</div>
				</section>

				<form class="raise-form" onsubmit={handleSubmit}>
					{#if error}
						<div class="form-error" role="alert">{error}</div>
					{/if}

					<CairnFormFields
						mode="raise"
						bind:state={formState}
						disabled={submitting}
						spacesSupported={data.spacesSupported}
					/>

					<div class="submit-row">
						<Button type="submit" variant="primary" disabled={submitting}>
							{submitting ? 'Raising cairn...' : 'Raise cairn'}
						</Button>
						<Button href="/journal" variant="ghost" disabled={submitting}>
							Cancel
						</Button>
					</div>
				</form>
			{/if}
		</div>
	</main>

	<BottomNav />
</div>

<style>
	.raise-wrap {
		display: flex;
		flex-direction: column;
		gap: var(--space-8);
		padding: var(--space-4) 0 var(--space-12);
	}

	.page-header {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
	}

	.page-title {
		font-size: var(--text-2xl);
		margin: 0;
	}

	.page-intro {
		margin: 0;
		font-size: var(--text-sm);
		color: var(--color-text-muted);
	}

	.allowlist-card {
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
		padding: var(--space-6);
		background: var(--color-bg-subtle);
		border: 1px solid var(--color-bg-deep);
	}

	.allowlist-title {
		font-size: var(--text-xl);
		margin: 0;
	}

	.allowlist-body {
		margin: 0;
		font-size: var(--text-sm);
		color: var(--color-text-muted);
		line-height: 1.6;
	}

	.allowlist-actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-3);
	}

	.templates-section {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
	}

	.templates-header {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--space-2);
	}

	.templates-title {
		font-size: var(--text-lg);
		margin: 0;
	}

	.templates-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr));
		gap: var(--space-3);
	}

	.template-card {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--space-1);
		padding: var(--space-3);
		text-align: left;
		background: var(--color-bg-subtle);
		border: 1px solid var(--color-bg-deep);
		color: var(--color-text);
		cursor: pointer;
		transition: border-color var(--transition-fast);
	}

	.template-card:hover:not(:disabled) {
		border-color: var(--color-accent);
	}

	.template-card-active {
		border-color: var(--color-accent);
		background: color-mix(in srgb, var(--color-accent) 12%, var(--color-bg-subtle));
	}

	.template-symbol {
		font-size: var(--text-lg);
		line-height: 1.2;
	}

	.template-name {
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		color: var(--color-text);
		letter-spacing: 0.02em;
	}

	.template-tagline {
		font-size: var(--text-xs);
		color: var(--color-text-muted);
		line-height: 1.4;
	}

	.raise-form {
		display: flex;
		flex-direction: column;
		gap: var(--space-6);
	}

	.form-error {
		padding: var(--space-3);
		border: 1px solid var(--color-error);
		color: var(--color-error);
		font-size: var(--text-sm);
	}

	.submit-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-3);
	}
</style>
