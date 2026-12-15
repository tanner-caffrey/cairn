<script lang="ts">
	import type { PageData } from './$types';
	import type { BlockedItem, CairnReport } from '$lib/server/blocklist';
	import NavBar from '$lib/components/ui/NavBar.svelte';
	import BottomNav from '$lib/components/ui/BottomNav.svelte';
	import Button from '$lib/components/ui/Button.svelte';
	import Input from '$lib/components/ui/Input.svelte';

	let { data }: { data: PageData } = $props();

	let blockedOverride = $state<BlockedItem[] | null>(null);
	let reportsOverride = $state<CairnReport[] | null>(null);

	let blocked = $derived(blockedOverride ?? data.blocked);
	let reports = $derived(reportsOverride ?? data.reports);

	// Reset local overrides when server load data changes
	$effect(() => {
		void data.blocked;
		void data.reports;
		blockedOverride = null;
		reportsOverride = null;
	});

	let reportTab = $state<'open' | 'resolved'>('open');
	let busyId = $state<string | null>(null);
	let statusMessage = $state<string | null>(null);
	let errorMessage = $state<string | null>(null);

	// Manual add form
	let blockType = $state<'cairn' | 'creator'>('cairn');
	let blockTarget = $state('');
	let blockReason = $state('');
	let adding = $state(false);

	let openReports = $derived(reports.filter((r) => r.status === 'open'));
	let closedReports = $derived(reports.filter((r) => r.status !== 'open'));
	let displayedReports = $derived(reportTab === 'open' ? openReports : closedReports);

	function extractCreatorDid(target: string): string | null {
		const trimmed = target.trim();
		if (trimmed.startsWith('did:')) return trimmed;
		if (trimmed.startsWith('at://')) {
			const rest = trimmed.slice('at://'.length);
			const did = rest.split('/')[0];
			if (did && did.startsWith('did:')) return did;
		}
		if (trimmed.startsWith('at:space/')) {
			const rest = trimmed.slice('at:space/'.length);
			const did = rest.split('/')[0];
			if (did && did.startsWith('did:')) return did;
		}
		return null;
	}

	function formatDate(iso: string): string {
		try {
			return new Date(iso).toLocaleString(undefined, {
				year: 'numeric',
				month: 'short',
				day: 'numeric',
				hour: '2-digit',
				minute: '2-digit'
			});
		} catch {
			return iso;
		}
	}

	async function refreshFromApi() {
		const res = await fetch('/api/admin/blocklist');
		if (!res.ok) return;
		const payload = (await res.json()) as {
			blocked?: BlockedItem[];
			reports?: CairnReport[];
		};
		if (Array.isArray(payload.blocked)) blockedOverride = payload.blocked;
		if (Array.isArray(payload.reports)) reportsOverride = payload.reports;
	}

	async function handleBlockFromReport(
		report: CairnReport,
		type: 'cairn' | 'creator',
		target: string
	) {
		busyId = report.id;
		errorMessage = null;
		statusMessage = null;
		try {
			const res = await fetch('/api/admin/blocklist', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					type,
					target,
					reason: report.reason,
					reportId: report.id
				})
			});
			const payload = (await res.json().catch(() => ({}))) as { error?: string };
			if (!res.ok) {
				throw new Error(payload.error || 'Failed to block target');
			}
			await refreshFromApi();
			statusMessage = `Blocked ${type} and resolved report.`;
		} catch (err) {
			errorMessage = err instanceof Error ? err.message : 'Failed to block target';
		} finally {
			busyId = null;
		}
	}

	async function handleDismissReport(report: CairnReport) {
		busyId = report.id;
		errorMessage = null;
		statusMessage = null;
		try {
			const res = await fetch('/api/admin/blocklist', {
				method: 'PATCH',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					reportId: report.id,
					status: 'dismissed'
				})
			});
			const payload = (await res.json().catch(() => ({}))) as { error?: string };
			if (!res.ok) {
				throw new Error(payload.error || 'Failed to dismiss report');
			}
			await refreshFromApi();
			statusMessage = 'Report dismissed.';
		} catch (err) {
			errorMessage = err instanceof Error ? err.message : 'Failed to dismiss report';
		} finally {
			busyId = null;
		}
	}

	async function handleManualAdd(e: SubmitEvent) {
		e.preventDefault();
		const target = blockTarget.trim();
		const reason = blockReason.trim();
		if (!target || !reason) return;

		adding = true;
		errorMessage = null;
		statusMessage = null;
		try {
			const res = await fetch('/api/admin/blocklist', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					type: blockType,
					target,
					reason
				})
			});
			const payload = (await res.json().catch(() => ({}))) as { error?: string };
			if (!res.ok) {
				throw new Error(payload.error || 'Failed to add blocklist entry');
			}
			blockTarget = '';
			blockReason = '';
			await refreshFromApi();
			statusMessage = `Added ${blockType} to blocklist.`;
		} catch (err) {
			errorMessage = err instanceof Error ? err.message : 'Failed to add blocklist entry';
		} finally {
			adding = false;
		}
	}

	async function handleUnblock(item: BlockedItem) {
		busyId = item.id;
		errorMessage = null;
		statusMessage = null;
		try {
			const res = await fetch('/api/admin/blocklist', {
				method: 'DELETE',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ id: item.id })
			});
			const payload = (await res.json().catch(() => ({}))) as { error?: string };
			if (!res.ok) {
				throw new Error(payload.error || 'Failed to unblock item');
			}
			await refreshFromApi();
			statusMessage = 'Removed entry from blocklist.';
		} catch (err) {
			errorMessage = err instanceof Error ? err.message : 'Failed to unblock item';
		} finally {
			busyId = null;
		}
	}
</script>

<svelte:head>
	<title>Admin Blocklist — Cairn</title>
</svelte:head>

<div class="page">
	<NavBar showNav session={data.session} />

	<main class="page-content wideContent">
		{#if !data.authorized}
			<section class="card noticeCard">
				<span class="meta">ACCESS RESTRICTED</span>
				<h1>Admin access required</h1>
				<p class="muted">
					This moderation console is restricted to configured Cairn administrators.
				</p>
				<div class="row">
					{#if !data.isLoggedIn}
						<Button href="/login">Sign in</Button>
					{/if}
					<Button variant="secondary" href="/">Return to the Trail</Button>
				</div>
			</section>
		{:else}
			<div class="stack">
				<header class="header">
					<span class="meta">APP-VIEW MODERATION</span>
					<h1>Blocklist &amp; Reports</h1>
					<p class="muted">
						Blocked cairns and creators are hidden from cairn.garden discovery and
						viewer pages while their underlying ATProto records remain untouched on
						their own PDS.
					</p>
				</header>

				{#if errorMessage}
					<div class="banner errorBanner" role="alert">{errorMessage}</div>
				{/if}
				{#if statusMessage}
					<div class="banner successBanner" role="status">{statusMessage}</div>
				{/if}

				<!-- Reports queue -->
				<section class="card">
					<div class="sectionHeader">
						<h2>Reports</h2>
						<div class="tabs" role="tablist">
							<button
								type="button"
								role="tab"
								aria-selected={reportTab === 'open'}
								class="tabBtn"
								class:tabActive={reportTab === 'open'}
								onclick={() => (reportTab = 'open')}
							>
								Open ({openReports.length})
							</button>
							<button
								type="button"
								role="tab"
								aria-selected={reportTab === 'resolved'}
								class="tabBtn"
								class:tabActive={reportTab === 'resolved'}
								onclick={() => (reportTab = 'resolved')}
							>
								Resolved ({closedReports.length})
							</button>
						</div>
					</div>

					{#if displayedReports.length === 0}
						<p class="emptyText">
							{reportTab === 'open' ? 'No open reports.' : 'No resolved reports yet.'}
						</p>
					{:else}
						<div class="list">
							{#each displayedReports as report (report.id)}
								{@const creatorDid = extractCreatorDid(report.target)}
								<article class="listItem">
									<div class="itemTop">
										<span class="badge">{report.targetType}</span>
										{#if report.status !== 'open'}
											<span class="badge badgeMuted">{report.status}</span>
										{/if}
										<span class="meta">{formatDate(report.createdAt)}</span>
									</div>

									<p class="targetMono">{report.target}</p>
									<p class="reason"><strong>Reason:</strong> {report.reason}</p>
									{#if report.details}
										<p class="details">{report.details}</p>
									{/if}
									{#if report.reporterDid}
										<p class="meta">Reported by {report.reporterDid}</p>
									{/if}

									{#if report.status === 'open'}
										<div class="itemActions">
											{#if report.targetType !== 'creator'}
												<Button
													variant="danger"
													size="sm"
													disabled={busyId === report.id}
													onclick={() =>
														handleBlockFromReport(
															report,
															'cairn',
															report.target
														)}
												>
													Block Cairn
												</Button>
											{/if}
											{#if creatorDid}
												<Button
													variant="danger"
													size="sm"
													disabled={busyId === report.id}
													onclick={() =>
														handleBlockFromReport(
															report,
															'creator',
															creatorDid
														)}
												>
													Block Creator
												</Button>
											{/if}
											<Button
												variant="secondary"
												size="sm"
												disabled={busyId === report.id}
												onclick={() => handleDismissReport(report)}
											>
												Dismiss
											</Button>
										</div>
									{:else if report.resolvedAt}
										<p class="meta">
											Updated {formatDate(report.resolvedAt)}{report.resolvedBy
												? ` by ${report.resolvedBy}`
												: ''}
										</p>
									{/if}
								</article>
							{/each}
						</div>
					{/if}
				</section>

				<!-- Manual add to blocklist -->
				<section class="card">
					<h2>Add to Blocklist</h2>
					<form class="addForm" onsubmit={handleManualAdd}>
						<div class="typeToggle" role="radiogroup" aria-label="Block target type">
							<button
								type="button"
								class="tabBtn"
								class:tabActive={blockType === 'cairn'}
								onclick={() => (blockType = 'cairn')}
							>
								Cairn URI
							</button>
							<button
								type="button"
								class="tabBtn"
								class:tabActive={blockType === 'creator'}
								onclick={() => (blockType = 'creator')}
							>
								Creator DID
							</button>
						</div>

						<Input
							label={blockType === 'cairn' ? 'Cairn AT-URI' : 'Creator DID'}
							name="target"
							bind:value={blockTarget}
							placeholder={blockType === 'cairn'
								? 'at://did:plc:.../garden.cairn.definition/...'
								: 'did:plc:...'}
							required
							disabled={adding}
						/>

						<Input
							label="Reason"
							name="reason"
							bind:value={blockReason}
							placeholder="Spam, harassment, or policy violation"
							required
							disabled={adding}
						/>

						<div>
							<Button
								type="submit"
								variant="danger"
								disabled={adding || !blockTarget.trim() || !blockReason.trim()}
							>
								{adding ? 'Adding…' : 'Add to Blocklist'}
							</Button>
						</div>
					</form>
				</section>

				<!-- Active blocklist -->
				<section class="card">
					<div class="sectionHeader">
						<h2>Blocked Items ({blocked.length})</h2>
					</div>

					{#if blocked.length === 0}
						<p class="emptyText">No blocked cairns or creators.</p>
					{:else}
						<div class="list">
							{#each blocked as item (item.id)}
								<article class="listItem">
									<div class="itemTop">
										<span class="badge">{item.type}</span>
										<span class="meta">{formatDate(item.blockedAt)}</span>
									</div>
									<p class="targetMono">{item.target}</p>
									<p class="reason">{item.reason}</p>
									<p class="meta">Blocked by {item.blockedBy}</p>
									<div class="itemActions">
										<Button
											variant="secondary"
											size="sm"
											disabled={busyId === item.id}
											onclick={() => handleUnblock(item)}
										>
											{busyId === item.id ? 'Removing…' : 'Unblock'}
										</Button>
									</div>
								</article>
							{/each}
						</div>
					{/if}
				</section>
			</div>
		{/if}
	</main>

	{#if data.session}
		<BottomNav />
	{/if}
</div>

<style>
	.wideContent {
		max-width: 48rem;
	}

	.stack {
		display: flex;
		flex-direction: column;
		gap: var(--space-6);
		padding-top: var(--space-6);
		padding-bottom: var(--space-12);
	}

	.noticeCard {
		margin-top: var(--space-8);
	}

	.header {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
	}

	.card {
		padding: var(--space-6);
		background: var(--color-bg-subtle);
		border: 1px solid var(--color-bg-deep);
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
	}

	.card h2 {
		font-size: var(--text-xl);
	}

	.muted {
		margin: 0;
		color: var(--color-text-muted);
	}

	.row {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-3);
	}

	.banner {
		padding: var(--space-3) var(--space-4);
		font-size: var(--text-sm);
		border: 1px solid var(--color-bg-deep);
	}

	.errorBanner {
		border-color: var(--color-error);
		color: var(--color-error);
	}

	.successBanner {
		border-color: var(--color-success);
		color: var(--color-success);
	}

	.sectionHeader {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
	}

	.tabs,
	.typeToggle {
		display: flex;
		gap: var(--space-2);
	}

	.tabBtn {
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		color: var(--color-text-muted);
		background: transparent;
		border: 1px solid var(--color-bg-deep);
		padding: var(--space-1) var(--space-3);
		cursor: pointer;
		transition:
			color var(--transition-fast),
			border-color var(--transition-fast),
			background-color var(--transition-fast);
	}

	.tabBtn:hover {
		color: var(--color-text);
		border-color: var(--color-accent);
	}

	.tabActive {
		color: var(--color-bg);
		background-color: var(--color-accent);
		border-color: var(--color-accent);
	}

	.tabActive:hover {
		color: var(--color-bg);
	}

	.emptyText {
		margin: 0;
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		color: var(--color-text-subtle);
	}

	.list {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
	}

	.listItem {
		padding: var(--space-4);
		background: var(--color-bg);
		border: 1px solid var(--color-bg-deep);
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
	}

	.itemTop {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
	}

	.badge {
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		text-transform: uppercase;
		color: var(--color-accent);
		border: 1px solid var(--color-accent);
		padding: 1px var(--space-2);
	}

	.badgeMuted {
		color: var(--color-text-muted);
		border-color: var(--color-bg-deep);
	}

	.targetMono {
		margin: 0;
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		color: var(--color-text);
		word-break: break-all;
	}

	.reason {
		margin: 0;
		font-size: var(--text-sm);
		color: var(--color-text);
	}

	.details {
		margin: 0;
		font-size: var(--text-sm);
		color: var(--color-text-muted);
		white-space: pre-wrap;
	}

	.itemActions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		margin-top: var(--space-2);
	}

	.addForm {
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
	}
</style>
