<script lang="ts">
	import type { PageData } from './$types';
	import NavBar from '$lib/components/ui/NavBar.svelte';
	import Button from '$lib/components/ui/Button.svelte';
	import Input from '$lib/components/ui/Input.svelte';

	let { data }: { data: PageData } = $props();

	let handle = $state('');
	let loading = $state(false);
	let error = $state<string | null>(null);

	let errorMessage = $derived.by(() => {
		if (error) return error;
		if (data.errorParam === 'not_allowed') {
			return 'Access restricted. Cairn is currently invite-only.';
		}
		if (data.errorParam) {
			return 'Authentication failed. Please try again.';
		}
		return null;
	});

	async function handleSubmit(e: SubmitEvent) {
		e.preventDefault();
		const cleaned = handle.trim();
		if (!cleaned) return;

		loading = true;
		error = null;

		try {
			const res = await fetch('/api/auth/login', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ handle: cleaned })
			});

			const payload = (await res.json().catch(() => ({}))) as {
				authUrl?: string;
				url?: string;
				error?: string;
			};

			if (!res.ok) {
				throw new Error(payload.error || 'Login failed');
			}

			const redirectUrl = payload.authUrl || payload.url;
			if (!redirectUrl) {
				throw new Error('Missing authorization URL');
			}

			window.location.href = redirectUrl;
		} catch (err) {
			error = err instanceof Error ? err.message : 'Login failed';
			loading = false;
		}
	}

	async function handleMockLogin() {
		loading = true;
		error = null;

		try {
			const res = await fetch('/api/auth/mock', { method: 'POST' });
			if (!res.ok) {
				throw new Error('Mock login failed');
			}
			window.location.href = '/journal';
		} catch (err) {
			error = err instanceof Error ? err.message : 'Mock login failed';
			loading = false;
		}
	}
</script>

<svelte:head>
	<title>Sign In — Cairn</title>
</svelte:head>

<div class="page">
	<NavBar session={data.session} />

	<main class="page-content">
		<div class="container">
			<section class="card">
				<h1 class="heading">Sign In</h1>
				<p class="intro">Enter your ATProto handle to continue.</p>

				{#if errorMessage}
					<div class="errorBanner" role="alert">
						{errorMessage}
					</div>
				{/if}

				<form class="form" onsubmit={handleSubmit}>
					<Input
						label="Your handle"
						name="handle"
						bind:value={handle}
						placeholder="alice.bsky.social"
						required
						disabled={loading}
						autocomplete="username"
					/>

					<Button type="submit" disabled={loading || !handle.trim()}>
						{loading ? 'Redirecting…' : 'Continue'}
					</Button>
				</form>

				{#if data.mockAvailable}
					<div class="mockSection">
						<Button
							variant="secondary"
							onclick={handleMockLogin}
							disabled={loading}
							class="fullWidth"
						>
							Use mock account (dev only)
						</Button>
						<p class="meta mockHint">pilgrim.test with sample cairns</p>
					</div>
				{/if}
			</section>

			<section class="card">
				<h2 class="subHeading">New to ATProto?</h2>
				<p class="subText">
					Create an account on
					<a href="https://bsky.app" target="_blank" rel="noopener noreferrer">Bluesky</a>
					to get started. Any ATProto account can visit cairns, leave tokens, and carry charms.
				</p>
			</section>
		</div>
	</main>
</div>

<style>
	.container {
		max-width: 24rem;
		margin: var(--space-12) auto 0;
		display: flex;
		flex-direction: column;
		gap: var(--space-6);
	}

	.card {
		padding: var(--space-6);
		background: var(--color-bg-subtle);
		border: 1px solid var(--color-bg-deep);
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
	}

	.heading {
		font-size: var(--text-2xl);
		margin: 0;
	}

	.intro {
		margin: 0;
		color: var(--color-text-muted);
	}

	.errorBanner {
		padding: var(--space-3);
		border: 1px solid var(--color-error);
		color: var(--color-error);
		font-size: var(--text-sm);
	}

	.form {
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
	}

	.mockSection {
		margin-top: var(--space-2);
		padding-top: var(--space-4);
		border-top: 1px solid var(--color-bg-deep);
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
	}

	.mockSection :global(.fullWidth) {
		width: 100%;
	}

	.mockHint {
		margin: 0;
		text-align: center;
	}

	.subHeading {
		font-size: var(--text-xl);
		margin: 0;
	}

	.subText {
		margin: 0;
		color: var(--color-text-muted);
		font-size: var(--text-sm);
	}
</style>
