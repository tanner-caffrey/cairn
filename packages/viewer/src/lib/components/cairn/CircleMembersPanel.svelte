<script lang="ts">
	import type { CircleMember } from '@cairn-garden/sdk';
	import Button from '$lib/components/ui/Button.svelte';
	import Input from '$lib/components/ui/Input.svelte';

	type DisplayCircleMember = CircleMember & { handle?: string };

	interface Props {
		spaceUri: string;
		initialMembers?: DisplayCircleMember[];
		creatorDid: string;
	}

	let { spaceUri, initialMembers = [], creatorDid }: Props = $props();

	let updatedMembers = $state<DisplayCircleMember[] | null>(null);
	const members = $derived(updatedMembers ?? initialMembers);
	let memberInput = $state('');
	let adding = $state(false);
	let removingDid = $state<string | null>(null);
	let error = $state<string | null>(null);
	let notice = $state<string | null>(null);

	async function handleAdd(e: SubmitEvent) {
		e.preventDefault();
		const cleaned = memberInput.trim().replace(/^@/, '');
		if (!cleaned) return;

		adding = true;
		error = null;
		notice = null;

		try {
			const res = await fetch('/api/cairns/members', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ spaceUri, member: cleaned })
			});

			const data = (await res.json().catch(() => ({}))) as {
				members?: CircleMember[];
				error?: string;
			};

			if (!res.ok) {
				throw new Error(data.error || 'Could not add circle member');
			}

			if (Array.isArray(data.members)) {
				updatedMembers = data.members;
			}
			memberInput = '';
			notice = `Added ${cleaned} to this Circle.`;
		} catch (err) {
			error = err instanceof Error ? err.message : 'Failed to add member';
		} finally {
			adding = false;
		}
	}

	async function handleRemove(did: string) {
		removingDid = did;
		error = null;
		notice = null;

		try {
			const res = await fetch('/api/cairns/members', {
				method: 'DELETE',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ spaceUri, did })
			});

			const data = (await res.json().catch(() => ({}))) as {
				members?: CircleMember[];
				error?: string;
			};

			if (!res.ok) {
				throw new Error(data.error || 'Could not remove member');
			}

			if (Array.isArray(data.members)) {
				updatedMembers = data.members;
			} else {
				updatedMembers = members.filter((m) => m.did !== did);
			}
			notice = 'Member removed from Circle.';
		} catch (err) {
			error = err instanceof Error ? err.message : 'Failed to remove member';
		} finally {
			removingDid = null;
		}
	}
</script>

<section class="panel" aria-label="Circle members">
	<div class="header">
		<h2 class="title">Circle Members</h2>
		<span class="meta">Invite-only ATProto Space</span>
	</div>

	<p class="desc">
		Only you and the accounts listed below can view this private Circle cairn or leave tokens
		here.
	</p>

	{#if error}
		<div class="error" role="alert">{error}</div>
	{/if}

	{#if notice}
		<div class="notice" role="status">{notice}</div>
	{/if}

	<form class="add-form" onsubmit={handleAdd}>
		<div class="add-input">
			<Input
				label="Add by handle or DID"
				bind:value={memberInput}
				placeholder="friend.bsky.social or did:plc:..."
				disabled={adding}
			/>
		</div>
		<Button type="submit" variant="secondary" disabled={adding || !memberInput.trim()}>
			{adding ? 'Adding...' : 'Add member'}
		</Button>
	</form>

	<div class="member-list">
		<div class="member-row">
			<div class="member-info">
				<span class="member-did">{creatorDid}</span>
				<span class="meta">Keeper (owner)</span>
			</div>
		</div>

		{#if members.length === 0}
			<p class="empty">No invited circle members yet.</p>
		{:else}
			{#each members as member (member.did)}
				<div class="member-row">
					<div class="member-info">
						{#if member.handle && member.handle !== member.did}
							<span class="member-handle">@{member.handle}</span>
						{/if}
						<span class="member-did">{member.did}</span>
						<span class="meta">
							{member.read ? 'Read' : ''}{member.read && member.write ? ' · ' : ''}{member.write
								? 'Write'
								: ''}
						</span>
					</div>
					<Button
						type="button"
						variant="ghost"
						size="sm"
						disabled={removingDid === member.did}
						onclick={() => handleRemove(member.did)}
					>
						{removingDid === member.did ? 'Removing...' : 'Remove'}
					</Button>
				</div>
			{/each}
		{/if}
	</div>
</section>

<style>
	.panel {
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
		padding: var(--space-4);
		background: var(--color-bg-subtle);
		border: 1px solid var(--color-bg-deep);
	}

	.header {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--space-2);
	}

	.title {
		font-size: var(--text-lg);
		margin: 0;
		color: var(--color-text);
	}

	.desc {
		margin: 0;
		font-size: var(--text-sm);
		color: var(--color-text-muted);
	}

	.add-form {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		gap: var(--space-3);
	}

	.add-input {
		flex: 1;
		min-width: 14rem;
	}

	.member-list {
		display: flex;
		flex-direction: column;
	}

	.member-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		padding: var(--space-3) 0;
		border-top: 1px solid var(--color-bg-deep);
	}

	.member-info {
		display: flex;
		flex-direction: column;
		gap: var(--space-1);
		min-width: 0;
	}

	.member-did {
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		color: var(--color-text);
		word-break: break-all;
	}

	.empty {
		margin: var(--space-2) 0 0;
		font-size: var(--text-sm);
		color: var(--color-text-subtle);
	}

	.error {
		padding: var(--space-2) var(--space-3);
		border: 1px solid var(--color-error);
		color: var(--color-error);
		font-size: var(--text-sm);
	}

	.notice {
		padding: var(--space-2) var(--space-3);
		border: 1px solid var(--color-success);
		color: var(--color-text);
		font-family: var(--font-mono);
		font-size: var(--text-xs);
	}
</style>
