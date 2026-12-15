<script lang="ts">
	import { untrack } from 'svelte';
	import { goto, invalidateAll } from '$app/navigation';
	import type { PageData } from './$types';
	import NavBar from '$lib/components/ui/NavBar.svelte';
	import Button from '$lib/components/ui/Button.svelte';
	import CairnFormFields, {
		buildCairnPayload,
		createInitialCairnFormState,
		type CairnFormState
	} from '$lib/components/cairn/CairnFormFields.svelte';
	import CircleMembersPanel from '$lib/components/cairn/CircleMembersPanel.svelte';

	let { data }: { data: PageData } = $props();

	let formState = $state<CairnFormState>(
		untrack(() => createInitialCairnFormState(data.cairn.value))
	);
	let saving = $state(false);
	let saveError = $state<string | null>(null);
	let saveNotice = $state<string | null>(null);

	let confirmDelete = $state(false);
	let deleting = $state(false);
	let deleteError = $state<string | null>(null);

	const cairnHref = $derived(
		`/c/${encodeURIComponent(data.handle)}/${encodeURIComponent(data.cairnName)}`
	);

	async function handleSave(e: SubmitEvent) {
		e.preventDefault();
		saveError = null;
		saveNotice = null;

		if (!formState.title.trim()) {
			saveError = 'Title is required.';
			return;
		}

		saving = true;
		try {
			const res = await fetch('/api/cairns/update', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					cairnUri: data.cairn.uri,
					...buildCairnPayload(formState)
				})
			});

			const result = (await res.json().catch(() => ({}))) as { error?: string };
			if (!res.ok) {
				throw new Error(result.error || 'Could not update cairn');
			}

			saveNotice = 'Settings saved to your ATProto repository.';
			await invalidateAll();
		} catch (err) {
			saveError = err instanceof Error ? err.message : 'Something went wrong';
		} finally {
			saving = false;
		}
	}

	async function handleDelete() {
		deleting = true;
		deleteError = null;

		try {
			const res = await fetch('/api/cairns/delete', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ cairnUri: data.cairn.uri })
			});

			const result = (await res.json().catch(() => ({}))) as { error?: string };
			if (!res.ok) {
				throw new Error(result.error || 'Could not delete cairn');
			}

			await goto('/journal');
		} catch (err) {
			deleteError = err instanceof Error ? err.message : 'Delete failed';
			deleting = false;
		}
	}
</script>

<svelte:head>
	<title>Settings — {data.cairn.value.title} | Cairn</title>
</svelte:head>

<div class="page">
	<NavBar showNav session={data.session} />

	<main class="page-content">
		<div class="settings-wrap">
			<header class="header">
				<span class="meta">CAIRN SETTINGS</span>
				<h1 class="title">{data.cairn.value.title}</h1>
				<div class="header-links">
					<Button href={cairnHref} variant="ghost" size="sm">← Back to cairn</Button>
				</div>
			</header>

			<form class="settings-form" onsubmit={handleSave}>
				{#if saveError}
					<div class="error" role="alert">{saveError}</div>
				{/if}

				{#if saveNotice}
					<div class="notice" role="status">{saveNotice}</div>
				{/if}

				<CairnFormFields
					mode="settings"
					bind:state={formState}
					disabled={saving || deleting}
					spacesSupported={data.spacesSupported}
					existingImageUrl={data.existingImageUrl}
				/>

				<div class="submit-row">
					<Button type="submit" variant="primary" disabled={saving || deleting}>
						{saving ? 'Saving...' : 'Save changes'}
					</Button>
					<Button href={cairnHref} variant="ghost" disabled={saving || deleting}>
						Cancel
					</Button>
				</div>
			</form>

			{#if data.cairn.value.visibility === 'private' && data.cairn.value.spaceUri}
				<CircleMembersPanel
					spaceUri={data.cairn.value.spaceUri}
					initialMembers={data.circleMembers}
					creatorDid={data.creatorDid}
				/>
			{/if}

			<!-- Danger Zone -->
			<section class="danger-zone" aria-label="Danger zone">
				<h2 class="danger-title">Danger Zone</h2>
				<p class="danger-desc">
					Deleting this cairn removes the definition record from your ATProto repository,
					clears its short code, and removes it from discovery. Visitor records in other
					repositories remain owned by their authors.
				</p>

				{#if deleteError}
					<div class="error" role="alert">{deleteError}</div>
				{/if}

				{#if !confirmDelete}
					<div>
						<Button
							type="button"
							variant="danger"
							onclick={() => (confirmDelete = true)}
							disabled={saving || deleting}
						>
							Delete cairn
						</Button>
					</div>
				{:else}
					<div class="confirm-box">
						<p class="confirm-text">
							Permanently delete <strong>{data.cairn.value.title}</strong>? This cannot
							be undone.
						</p>
						<div class="confirm-actions">
							<Button
								type="button"
								variant="danger"
								onclick={handleDelete}
								disabled={deleting}
							>
								{deleting ? 'Deleting...' : 'Yes, delete cairn'}
							</Button>
							<Button
								type="button"
								variant="ghost"
								onclick={() => {
									confirmDelete = false;
									deleteError = null;
								}}
								disabled={deleting}
							>
								Cancel
							</Button>
						</div>
					</div>
				{/if}
			</section>
		</div>
	</main>
</div>

<style>
	.settings-wrap {
		display: flex;
		flex-direction: column;
		gap: var(--space-8);
		padding: var(--space-4) 0 var(--space-12);
	}

	.header {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
	}

	.title {
		font-size: var(--text-2xl);
		margin: 0;
	}

	.header-links {
		display: flex;
		margin-top: var(--space-1);
	}

	.settings-form {
		display: flex;
		flex-direction: column;
		gap: var(--space-6);
	}

	.submit-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-3);
	}

	.error {
		padding: var(--space-3);
		border: 1px solid var(--color-error);
		color: var(--color-error);
		font-size: var(--text-sm);
	}

	.notice {
		padding: var(--space-3);
		border: 1px solid var(--color-success);
		color: var(--color-text);
		font-family: var(--font-mono);
		font-size: var(--text-xs);
	}

	.danger-zone {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		padding: var(--space-4);
		border: 1px solid var(--color-error);
	}

	.danger-title {
		font-size: var(--text-lg);
		color: var(--color-error);
		margin: 0;
	}

	.danger-desc {
		margin: 0;
		font-size: var(--text-sm);
		color: var(--color-text-muted);
		line-height: 1.6;
	}

	.confirm-box {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		padding-top: var(--space-3);
		border-top: 1px solid color-mix(in srgb, var(--color-error) 40%, transparent);
	}

	.confirm-text {
		margin: 0;
		font-size: var(--text-sm);
		color: var(--color-text);
	}

	.confirm-actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
</style>
