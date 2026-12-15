<script lang="ts">
	import NavBar from '$lib/components/ui/NavBar.svelte';
</script>

<svelte:head>
	<title>Offline — Cairn</title>
</svelte:head>

<div class="page">
	<NavBar />

	<main class="page-content">
		<div class="container">
			<section class="card">
				<span class="meta">OFFLINE</span>
				<h1>You appear to be offline</h1>
				<p class="body">
					Some cached cairns may still be viewable. Try opening a cairn you&apos;ve
					recently visited, or reconnect to continue.
				</p>
				<a href="/" class="link">Return to the Trail</a>
			</section>
		</div>
	</main>
</div>

<style>
	.container {
		margin-top: var(--space-8);
	}

	.card {
		padding: var(--space-6);
		background: var(--color-bg-subtle);
		border: 1px solid var(--color-bg-deep);
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
	}

	.card h1 {
		font-size: var(--text-2xl);
	}

	.body {
		margin: 0;
		color: var(--color-text-muted);
	}

	.link {
		font-family: var(--font-mono);
		font-size: var(--text-sm);
	}
</style>
